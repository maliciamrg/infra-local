import { sshArgsForHost } from './server-stats.js';
import { parse as parseYaml } from 'yaml';

export const NFS_QUERY = 'midclt call sharing.nfs.query\n';

export function parseMaintenanceConfig(source) {
  const taskHeader = /^  tasks:\s*$/m.exec(source);
  if (!taskHeader) throw new Error('Missing maintenance task section');
  return parseYaml(source.slice(0, taskHeader.index));
}

export async function checkNfsMaproot(inventory, plays, runSsh) {
  const vars = Array.isArray(plays) ? plays.find((play) => play.hosts === 'truenas')?.vars : null;
  const paths = Array.isArray(vars?.nfs_shares_to_create)
    ? vars.nfs_shares_to_create.map((share) => share?.path)
    : null;
  const user = vars?.nfs_maproot_user;
  const group = vars?.nfs_maproot_group;
  if (!Array.isArray(paths) || !paths.length || paths.some((p) => typeof p !== 'string' || !p.startsWith('/')) ||
      typeof user !== 'string' || !user || typeof group !== 'string' || !group) {
    return { ok: false, reason: 'config' };
  }
  const hosts = inventory?.truenas?.hosts;
  if (!Array.isArray(hosts) || hosts.length !== 1 || !inventory?._meta?.hostvars?.[hosts[0]]) {
    return { ok: false, reason: 'inventory' };
  }
  let args;
  try {
    args = sshArgsForHost(hosts[0], inventory._meta.hostvars[hosts[0]]);
  } catch {
    return { ok: false, reason: 'inventory' };
  }
  let result;
  try {
    result = await runSsh(args, NFS_QUERY);
  } catch {
    return { ok: false, reason: 'ssh' };
  }
  if (!result.ok) return { ok: false, reason: 'ssh' };
  let shares;
  try {
    shares = JSON.parse(result.stdout);
  } catch {
    return { ok: false, reason: 'response' };
  }
  if (!Array.isArray(shares)) return { ok: false, reason: 'response' };
  const exports = paths.map((path) => {
    const matches = shares.filter((share) => share && share.path === path);
    const share = matches[0];
    return {
      path,
      ok: matches.length === 1 && share.maproot_user === user && share.maproot_group === group,
      user: share?.maproot_user || null,
      group: share?.maproot_group || null,
      missing: matches.length === 0,
      ambiguous: matches.length > 1
    };
  });
  return { ok: exports.every((item) => item.ok), exports, expectedUser: user, expectedGroup: group };
}
