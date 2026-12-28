import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkDavidUser, checkDavidAcls, hasDavidAcl } from '../api/truenas-acl-check.js';

const inventory = { truenas: { hosts: ['nas'] }, _meta: { hostvars: { nas: { ansible_host: 'nas.example' } } } };
const plays = [{ hosts: 'truenas', vars: { datasets_to_create: [{ name: 'pool/data' }, { name: 'pool/other' }] } }];
const ace = { tag: 'USER', id: 1001, type: 'ALLOW', perms: { BASIC: 'MODIFY' }, flags: { BASIC: 'INHERIT' } };
const acl = { acltype: 'NFS4', acl: [ace] };
const stub = async (args, script) => {
  assert.ok(args.includes('nas.example'));
  if (script.includes('user.query')) return { ok: true, stdout: JSON.stringify([{ username: 'david', uid: 1001 }]) };
  if (script.includes('pool.dataset.query')) return { ok: true, stdout: JSON.stringify([
    { name: 'pool/data', type: 'FILESYSTEM', mountpoint: '/mnt/pool/data' },
    { name: 'pool/other', type: 'FILESYSTEM', mountpoint: { value: '/mnt/pool/other' } }
  ]) };
  if (script.includes('filesystem.getacl')) return { ok: true, stdout: JSON.stringify(acl) };
  throw new Error('unexpected command');
};

test('requires a matching inheritable user allow with read, write and execute', () => {
  assert.equal(hasDavidAcl(acl, 1001), true);
  assert.equal(hasDavidAcl(acl, 1002), false);
  assert.equal(hasDavidAcl({ ...acl, acl: [{ ...ace, type: 'DENY' }] }, 1001), false);
  assert.equal(hasDavidAcl({ ...acl, acl: [ace, { type: 'DENY' }] }, 1001), false);
  assert.equal(hasDavidAcl({ ...acl, acl: [{ ...ace, flags: { BASIC: 'NOINHERIT' } }] }, 1001), false);
  assert.equal(hasDavidAcl({ acltype: 'POSIX1E', acl: [ace] }, 1001), false);
  assert.equal(hasDavidAcl({ ...acl, acl: [{ ...ace, perms: { READ_DATA: true, WRITE_DATA: true, APPEND_DATA: true, EXECUTE: true }, flags: { FILE_INHERIT: true, DIRECTORY_INHERIT: true } }] }, 1001), true);
  const perms = { READ: true, WRITE: true, EXECUTE: true };
  const posix = { acltype: 'POSIX1E', acl: [
    { tag: 'USER', id: 1001, default: false, perms },
    { tag: 'MASK', default: false, perms },
    { tag: 'USER', id: 1001, default: true, perms },
    { tag: 'MASK', default: true, perms }
  ] };
  assert.equal(hasDavidAcl(posix, 1001), true);
  assert.equal(hasDavidAcl({ ...posix, acl: posix.acl.slice(0, 3) }, 1001), false);
});

test('checks named user and each configured dataset without changing TrueNAS', async () => {
  assert.deepEqual(await checkDavidUser(inventory, stub), { ok: true, uid: 1001 });
  const result = await checkDavidAcls(inventory, plays, stub);
  assert.equal(result.ok, true);
  assert.deepEqual(result.datasets.map((d) => d.name), ['pool/data', 'pool/other']);
});

test('fails closed for missing users, datasets, ACLs and query errors', async () => {
  assert.equal((await checkDavidUser(inventory, async () => ({ ok: true, stdout: '[]' }))).reason, 'missing');
  assert.equal((await checkDavidUser({}, stub)).reason, 'inventory');
  assert.equal((await checkDavidAcls(inventory, [], stub)).reason, 'config');
  const missing = await checkDavidAcls(inventory, plays, async (args, script) =>
    script.includes('pool.dataset.query') ? { ok: true, stdout: '[]' } : stub(args, script));
  assert.equal(missing.ok, false);
  assert.equal(missing.datasets[0].reason, 'missing');
  const failed = await checkDavidAcls(inventory, plays, async (args, script) =>
    script.includes('filesystem.getacl') ? { ok: false } : stub(args, script));
  assert.equal(failed.ok, false);
  assert.equal(failed.datasets[0].reason, 'query');
});
