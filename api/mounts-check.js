import { sshArgsForHost } from './server-stats.js';

// Read-only: lists network mounts from /etc/fstab and checks that each is mounted.
// Listing a mount point triggers systemd automounts (x-systemd.automount), so an
// idle automount is not reported as missing. Nothing is mounted or changed by hand.
export const MOUNTS_SCRIPT = String.raw`
export LC_ALL=C
awk '$1 !~ /^#/ && NF>=3 && ($3=="cifs" || $3=="nfs" || $3=="nfs4") { print $1 "\t" $2 "\t" $3 }' /etc/fstab |
while IFS="$(printf '\t')" read -r src mp fs; do
  mp=$(printf '%b' "$mp")
  timeout 10 ls "$mp" >/dev/null 2>&1
  if findmnt -n -o FSTYPE --mountpoint "$mp" 2>/dev/null | grep -Eq '^(cifs|nfs|nfs4)$'; then state=mounted; else state=unmounted; fi
  printf 'mount\t%s\t%s\t%s\t%s\n' "$mp" "$src" "$fs" "$state"
done
`;

export function parseMounts(output) {
  const mounts = [];
  for (const line of output.split(/\r?\n/)) {
    const [type, path, source, fstype, state] = line.split('\t');
    if (type === 'mount' && path && (state === 'mounted' || state === 'unmounted')) {
      mounts.push({ path, source, fstype, mounted: state === 'mounted' });
    }
  }
  return mounts;
}

export async function checkMounts({ host, user, port, keyFile }, runSsh) {
  let args;
  try {
    args = sshArgsForHost('ubuntu', {
      ansible_host: host, ansible_user: user, ansible_port: port, ansible_ssh_private_key_file: keyFile
    });
  } catch {
    return { ok: false, reason: 'config' };
  }
  let ssh;
  try {
    ssh = await runSsh(args, MOUNTS_SCRIPT);
  } catch {
    return { ok: false, reason: 'ssh' };
  }
  if (!ssh.ok) return { ok: false, reason: 'ssh' };
  const mounts = parseMounts(ssh.stdout);
  if (!mounts.length) return { ok: false, reason: 'none' };
  const missing = mounts.filter((m) => !m.mounted);
  return { ok: missing.length === 0, reason: missing.length ? 'unmounted' : undefined, mounts, missingCount: missing.length };
}
