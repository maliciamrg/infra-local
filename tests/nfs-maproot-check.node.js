import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { checkNfsMaproot, NFS_QUERY, parseMaintenanceConfig } from '../api/nfs-maproot-check.js';

const inventory = { truenas: { hosts: ['nas'] }, _meta: { hostvars: { nas: { ansible_host: 'nas.example', ansible_user: 'admin' } } } };
const plays = [{ hosts: 'truenas', vars: {
  nfs_maproot_user: 'root', nfs_maproot_group: 'wheel',
  nfs_shares_to_create: [{ path: '/mnt/pool/data' }, { path: '/mnt/pool/ftp' }]
} }];
const share = (path, user = 'root', group = 'wheel') => ({ path, maproot_user: user, maproot_group: group });
const query = (shares) => async (args, input) => {
  assert.equal(input, NFS_QUERY);
  assert.ok(args.includes('admin@nas.example'));
  return { ok: true, stdout: JSON.stringify(shares) };
};

test('checks only configured exports and detects missing or mismatched mappings', async () => {
  const good = [share('/mnt/pool/data'), share('/mnt/pool/ftp'), share('/unmanaged', 'nobody', 'nogroup')];
  assert.equal((await checkNfsMaproot(inventory, plays, query(good))).ok, true);
  const bad = await checkNfsMaproot(inventory, plays, query([share('/mnt/pool/data', null)]));
  assert.equal(bad.ok, false);
  assert.equal(bad.exports[0].user, null);
  assert.equal(bad.exports[1].missing, true);
  const duplicate = await checkNfsMaproot(inventory, plays, query([good[0], good[0], good[1]]));
  assert.equal(duplicate.ok, false);
  assert.equal(duplicate.exports[0].ambiguous, true);
});

test('reports configuration, inventory, SSH and invalid response failures', async () => {
  assert.equal((await checkNfsMaproot(inventory, {}, query([]))).reason, 'config');
  assert.equal((await checkNfsMaproot({}, plays, query([]))).reason, 'inventory');
  assert.equal((await checkNfsMaproot(inventory, plays, async () => ({ ok: false }))).reason, 'ssh');
  assert.equal((await checkNfsMaproot(inventory, plays, async () => { throw new Error('failed'); })).reason, 'ssh');
  assert.equal((await checkNfsMaproot(inventory, plays, async () => ({ ok: true, stdout: '{}' }))).reason, 'response');
});

test('reads the actual maintenance playbook configuration', async () => {
  const source = await readFile(new URL('../ansible/playbooks/maintenance.yml', import.meta.url), 'utf8');
  const config = parseMaintenanceConfig(source);
  const result = await checkNfsMaproot(inventory, config, query([
    share('/mnt/BigBoy/Database'), share('/mnt/BigBoy/Ftp')
  ]));
  assert.equal(result.ok, true);
  assert.throws(() => parseMaintenanceConfig('---\n- hosts: truenas\n'), /task section/);
});
