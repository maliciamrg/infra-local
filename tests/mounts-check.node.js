import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkMounts, parseMounts, MOUNTS_SCRIPT } from '../api/mounts-check.js';

const target = { host: 'ubuntu.example', user: 'lab', port: 22, keyFile: '~/.ssh/key' };
const line = (path, state) => `mount\t${path}\t//nas/${path}\tcifs\t${state}\n`;

test('parses mounted and unmounted network mounts', () => {
  const mounts = parseMounts(line('/srv/Photo', 'mounted') + 'noise\n' + line('/srv/Home', 'unmounted'));
  assert.deepEqual(mounts.map((m) => [m.path, m.mounted]), [['/srv/Photo', true], ['/srv/Home', false]]);
});

test('reports ok only when every fstab network mount is mounted', async () => {
  const ok = await checkMounts(target, async () => ({ ok: true, stdout: line('/srv/Photo', 'mounted') }));
  assert.equal(ok.ok, true);
  const bad = await checkMounts(target, async () => ({ ok: true, stdout: line('/srv/Photo', 'mounted') + line('/srv/Home', 'unmounted') }));
  assert.equal(bad.ok, false);
  assert.equal(bad.reason, 'unmounted');
  assert.equal(bad.missingCount, 1);
});

test('reports SSH, empty fstab and configuration failures', async () => {
  assert.equal((await checkMounts(target, async () => ({ ok: false, stdout: '' }))).reason, 'ssh');
  assert.equal((await checkMounts(target, async () => { throw new Error('boom'); })).reason, 'ssh');
  assert.equal((await checkMounts(target, async () => ({ ok: true, stdout: '' }))).reason, 'none');
  assert.equal((await checkMounts({ ...target, host: '-oProxyCommand=x' }, async () => ({ ok: true, stdout: '' }))).reason, 'config');
});

test('script is read-only and sent over stdin', () => {
  assert.doesNotMatch(MOUNTS_SCRIPT, /\b(mount -a|umount|rm|sudo)\b/);
});
