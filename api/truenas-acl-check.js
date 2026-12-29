import { sshArgsForHost } from './server-stats.js';

const quote = (value) => `'${value.replace(/'/g, "'\\''")}'`;
const command = (method, ...args) =>
  `midclt call ${method} ${args.map((arg) => quote(JSON.stringify(arg))).join(' ')}\n`;
const USER_QUERY = command('user.query', [['username', '=', 'david']], { select: ['username', 'uid', 'group'] });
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
    const primaryGroup = found[0].group;
    return {
      ok: true,
      uid: found[0].uid,
      ...(primaryGroup && typeof primaryGroup === 'object'
        ? { group: { name: primaryGroup.bsdgrp_group, gid: primaryGroup.bsdgrp_gid } }
        : {})
    };
  } catch (error) {
    return { ok: false, reason: error.message === 'inventory' ? 'inventory' : 'query' };
  }
}

export function hasDavidAcl(acl, uid, gid) {
  if (!Number.isInteger(uid) || uid < 0 || !Number.isInteger(gid) || gid < 0 ||
      acl?.acltype !== 'POSIX1E' ||
      acl.uid !== uid || acl.gid !== gid || !Array.isArray(acl.acl)) return false;
  return [['USER_OBJ', true], ['GROUP_OBJ', true], ['OTHER', false]].every(([tag, write]) => {
    const matches = acl.acl.filter((entry) => entry.tag === tag && entry.default === false);
    return matches.length === 1 && matches[0].perms?.READ === true &&
      matches[0].perms?.WRITE === write && matches[0].perms?.EXECUTE === true;
  });
}

export async function checkDavidAcls(inventory, plays, runSsh, userResult) {
  const user = userResult || await checkDavidUser(inventory, runSsh);
  if (!user.ok) return { ok: false, reason: 'user' };
  if (!Number.isInteger(user.uid) || user.uid < 0 ||
      !Number.isInteger(user.group?.gid) || user.group.gid < 0 || typeof user.group?.name !== 'string') {
    return { ok: false, reason: 'primary-group-unavailable' };
  }
  if (user.group.name !== 'david') return { ok: false, reason: 'primary-group-not-david' };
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
        const ok = hasDavidAcl(acl, user.uid, user.group.gid);
        return { name, ok, reason: ok ? undefined : 'acl' };
      } catch {
        return { name, ok: false, reason: 'query' };
      }
    }));
    return { ok: results.every((r) => r.ok), datasets: results };
  } catch {
    return { ok: false, reason: 'query' };
  }
}
