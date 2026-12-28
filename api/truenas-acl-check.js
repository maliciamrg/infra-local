import { sshArgsForHost } from './server-stats.js';

const quote = (value) => `'${value.replace(/'/g, "'\\''")}'`;
const command = (method, ...args) =>
  `midclt call ${method} ${args.map((arg) => quote(JSON.stringify(arg))).join(' ')}\n`;
const USER_QUERY = command('user.query', [['username', '=', 'david']], { select: ['username', 'uid'] });
const DATASET_QUERY = command('pool.dataset.query', [], { select: ['name', 'mountpoint', 'type'] });

function sshArgs(inventory) {
  const hosts = inventory?.truenas?.hosts;
  if (!Array.isArray(hosts) || hosts.length !== 1 || !inventory?._meta?.hostvars?.[hosts[0]]) throw new Error('inventory');
  return sshArgsForHost(hosts[0], inventory._meta.hostvars[hosts[0]]);
}

async function query(runSsh, args, script) {
  const result = await runSsh(args, script);
  if (!result.ok) throw new Error('ssh');
  return JSON.parse(result.stdout);
}

export async function checkDavidUser(inventory, runSsh) {
  try {
    const users = await query(runSsh, sshArgs(inventory), USER_QUERY);
    if (!Array.isArray(users)) return { ok: false, reason: 'response' };
    const found = users.filter((u) => u.username === 'david' && Number.isInteger(u.uid) && u.uid >= 0);
    if (found.length !== 1) return { ok: false, reason: found.length ? 'ambiguous' : 'missing' };
    return { ok: true, uid: found[0].uid };
  } catch (error) {
    return { ok: false, reason: error.message === 'inventory' ? 'inventory' : 'query' };
  }
}

export function hasDavidAcl(acl, uid) {
  if (!Array.isArray(acl?.acl)) return false;
  const entries = acl.acl;
  if (acl.acltype === 'POSIX1E') {
    const rwx = (entry) => entry.perms?.READ === true && entry.perms?.WRITE === true && entry.perms?.EXECUTE === true;
    return [false, true].every((isDefault) =>
      entries.some((entry) => entry.tag === 'USER' && entry.id === uid && entry.default === isDefault && rwx(entry)) &&
      entries.some((entry) => entry.tag === 'MASK' && entry.default === isDefault && rwx(entry))
    );
  }
  if (acl.acltype !== 'NFS4') return false;
  // An applicable deny can override an allow depending on ordering and group membership.
  if (entries.some((entry) => entry.type === 'DENY')) return false;
  return entries.some((entry) => {
    if (entry.tag !== 'USER' || entry.id !== uid || entry.type !== 'ALLOW') return false;
    const p = entry.perms || {};
    const f = entry.flags || {};
    const permissions = ['MODIFY', 'FULL_CONTROL'].includes(p.BASIC) ||
      (p.READ_DATA === true && p.WRITE_DATA === true && p.APPEND_DATA === true && p.EXECUTE === true);
    const inheritance = f.BASIC === 'INHERIT' ||
      (f.FILE_INHERIT === true && f.DIRECTORY_INHERIT === true &&
       !f.INHERIT_ONLY && !f.NO_PROPAGATE_INHERIT);
    return permissions && inheritance;
  });
}

export async function checkDavidAcls(inventory, plays, runSsh, userResult) {
  const user = userResult || await checkDavidUser(inventory, runSsh);
  if (!user.ok) return { ok: false, reason: 'user' };
  const vars = Array.isArray(plays) ? plays.find((play) => play.hosts === 'truenas')?.vars : null;
  const names = Array.isArray(vars?.datasets_to_create) ? vars.datasets_to_create.map((d) => d?.name) : [];
  if (!names.length || names.some((n) => typeof n !== 'string' || !/^[A-Za-z0-9_.:-]+(?:\/[A-Za-z0-9_.:-]+)+$/.test(n))) {
    return { ok: false, reason: 'config' };
  }
  try {
    const args = sshArgs(inventory);
    const datasets = await query(runSsh, args, DATASET_QUERY);
    if (!Array.isArray(datasets)) return { ok: false, reason: 'response' };
    const results = await Promise.all(names.map(async (name) => {
      const matches = datasets.filter((d) => d.name === name);
      if (matches.length !== 1) return { name, ok: false, reason: matches.length ? 'ambiguous' : 'missing' };
      const dataset = matches[0];
      const mountpoint = typeof dataset.mountpoint === 'string' ? dataset.mountpoint : dataset.mountpoint?.value;
      if (dataset.type !== 'FILESYSTEM' || typeof mountpoint !== 'string' || !mountpoint.startsWith('/')) {
        return { name, ok: false, reason: 'mountpoint' };
      }
      try {
        const acl = await query(runSsh, args, command('filesystem.getacl', mountpoint, false, false));
        return { name, ok: hasDavidAcl(acl, user.uid), reason: hasDavidAcl(acl, user.uid) ? undefined : 'acl' };
      } catch {
        return { name, ok: false, reason: 'query' };
      }
    }));
    return { ok: results.every((r) => r.ok), datasets: results };
  } catch {
    return { ok: false, reason: 'query' };
  }
}
