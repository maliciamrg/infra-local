import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkDavidUser, checkDavidAcls, hasDavidAcl } from '../api/truenas-acl-check.js';

const inventory = { truenas: { hosts: ['nas'] }, _meta: { hostvars: { nas: { ansible_host: 'nas.example' } } } };
const plays = [{ hosts: 'truenas', vars: { datasets_to_create: [{ name: 'pool/data' }, { name: 'pool/other' }] } }];
const rwx = { READ: true, WRITE: true, EXECUTE: true };
const rx = { READ: true, WRITE: false, EXECUTE: true };
const acl = {
  path: '/mnt/pool/data', user: null, group: null, uid: 3000, gid: 3001, acltype: 'POSIX1E', trivial: true,
  acl: [
    { tag: 'USER_OBJ', perms: rwx, default: false, id: -1, who: null },
    { tag: 'GROUP_OBJ', perms: rwx, default: false, id: -1, who: null },
    { tag: 'OTHER', perms: rx, default: false, id: -1, who: null }
  ]
};
const stub = async (args, script) => {
  assert.ok(args.includes('nas.example'));
  if (script.includes('user.query')) return { ok: true, stdout: JSON.stringify([{ username: 'david', uid: 3000, group: { id: 8, group: 'david', gid: 3001 } }]) };
  if (script.includes('pool.dataset.query')) return { ok: true, stdout: JSON.stringify([
    { name: 'pool/data', type: 'FILESYSTEM', mountpoint: '/mnt/pool/data' },
    { name: 'pool/other', type: 'FILESYSTEM', mountpoint: { value: '/mnt/pool/other' } }
  ]) };
  if (script.includes('filesystem.getacl')) return { ok: true, stdout: JSON.stringify(acl) };
  throw new Error('unexpected command');
};

test('matches trivial POSIX owner and group with rwx/rwx/r-x only', () => {
  assert.equal(hasDavidAcl(acl, 3000, 3001), true);
  assert.equal(hasDavidAcl({ ...acl, gid: 3000 }, 3000, 3000), true);
  assert.equal(hasDavidAcl(acl, 3002, 3001), false);
  assert.equal(hasDavidAcl(acl, 3000, 3002), false);
  assert.equal(hasDavidAcl(acl, undefined, undefined), false);
  assert.equal(hasDavidAcl({ ...acl, acltype: 'NFS4' }, 3000, 3001), false);
  assert.equal(hasDavidAcl({ ...acl, trivial: false }, 3000, 3001), false);
  assert.equal(hasDavidAcl({ ...acl, acl: [...acl.acl, { tag: 'USER', default: false, perms: rwx }] }, 3000, 3001), false);
  assert.equal(hasDavidAcl({ ...acl, acl: [...acl.acl, { tag: 'OTHER', default: true, perms: rx }] }, 3000, 3001), false);
  assert.equal(hasDavidAcl({ ...acl, acl: [acl.acl[0], acl.acl[1], { ...acl.acl[2], perms: rwx }] }, 3000, 3001), false);
  assert.equal(hasDavidAcl({ ...acl, acl: [acl.acl[0], { ...acl.acl[1], perms: rx }, acl.acl[2]] }, 3000, 3001), false);
  assert.equal(hasDavidAcl({ ...acl, acl: [acl.acl[0], acl.acl[0], acl.acl[2]] }, 3000, 3001), false);
  assert.equal(hasDavidAcl({ ...acl, acl: [acl.acl[0], acl.acl[1], { ...acl.acl[2], default: true }] }, 3000, 3001), false);
});

test('checks named user and group and each configured dataset without changing TrueNAS', async () => {
  assert.deepEqual(await checkDavidUser(inventory, stub), { ok: true, uid: 3000, group: { name: 'david', gid: 3001 } });
  const result = await checkDavidAcls(inventory, plays, stub);
  assert.equal(result.ok, true);
  assert.deepEqual(result.datasets.map((d) => d.name), ['pool/data', 'pool/other']);
});

test('fails closed for missing users, groups, datasets, ACLs and query errors', async () => {
  assert.equal((await checkDavidUser(inventory, async () => ({ ok: true, stdout: '[]' }))).reason, 'missing');
  assert.equal((await checkDavidUser({}, stub)).reason, 'inventory');
  assert.equal((await checkDavidAcls(inventory, [], stub)).reason, 'config');
  const withoutGroup = await checkDavidAcls(inventory, plays, async (args, script) =>
    script.includes('user.query') ? { ok: true, stdout: JSON.stringify([{ username: 'david', uid: 1234 }]) } : stub(args, script));
  assert.equal(withoutGroup.reason, 'primary-group-unavailable');
  const wrongGroup = await checkDavidAcls(inventory, plays, async (args, script) =>
    script.includes('user.query') ? { ok: true, stdout: JSON.stringify([{ username: 'david', uid: 1234, group: { group: 'staff', gid: 5678 } }]) } : stub(args, script));
  assert.equal(wrongGroup.reason, 'primary-group-not-david');
  const invalidGroup = await checkDavidAcls(inventory, plays, async (args, script) =>
    script.includes('user.query') ? { ok: true, stdout: JSON.stringify([{ username: 'david', uid: 1234, group: { group: 'david', id: 5678 } }]) } : stub(args, script));
  assert.equal(invalidGroup.reason, 'primary-group-unavailable');
  const missing = await checkDavidAcls(inventory, plays, async (args, script) =>
    script.includes('pool.dataset.query') ? { ok: true, stdout: '[]' } : stub(args, script));
  assert.equal(missing.ok, false);
  assert.equal(missing.datasets[0].reason, 'missing');
  const failed = await checkDavidAcls(inventory, plays, async (args, script) =>
    script.includes('filesystem.getacl') ? { ok: false } : stub(args, script));
  assert.equal(failed.ok, false);
  assert.equal(failed.datasets[0].reason, 'query');
});

test('uses current user UID and primary Unix GID, never group record ID', async () => {
  const currentUser = { username: 'david', uid: 4521, group: { group: 'david', id: 19, gid: 8246 } };
  const dynamicStub = async (args, script) => {
    if (script.includes('user.query')) return { ok: true, stdout: JSON.stringify([currentUser]) };
    if (script.includes('filesystem.getacl')) return { ok: true, stdout: JSON.stringify({ ...acl, uid: 4521, gid: 8246 }) };
    return stub(args, script);
  };
  assert.equal((await checkDavidAcls(inventory, plays, dynamicStub)).ok, true);
  const wrongOwnerGroup = async (args, script) => script.includes('filesystem.getacl')
    ? { ok: true, stdout: JSON.stringify({ ...acl, uid: 4521, gid: 19 }) }
    : dynamicStub(args, script);
  assert.equal((await checkDavidAcls(inventory, plays, wrongOwnerGroup)).ok, false);
});
