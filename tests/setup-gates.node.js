import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateGates, GATES_BY_STEP } from '../api/setup-gates.js';

test('gates follow the setup order and stop on failure', async () => {
  const calls = [];
  const checks = Object.fromEntries(['truenas-user', 'truenas-acl', 'nfs-maproot', 'mounts', 'ollama']
    .map((id) => [id, async () => { calls.push(id); return { ok: id !== 'mounts' }; }]));
  assert.deepEqual(await evaluateGates('truenas-maintenance', checks), []);
  const result = await evaluateGates('3d-printer', checks);
  assert.deepEqual(calls, ['truenas-user', 'truenas-acl', 'nfs-maproot', 'mounts']);
  assert.equal(result.at(-1).ok, false);
  assert.deepEqual(GATES_BY_STEP.install, ['truenas-user', 'truenas-acl', 'nfs-maproot']);
  assert.ok(GATES_BY_STEP['test-suite'].includes('ollama'));
  assert.equal((await evaluateGates('unknown', checks))[0].ok, false);
  calls.length = 0;
  await evaluateGates('test-suite', checks, { stopOnFailure: false });
  assert.deepEqual(calls, ['truenas-user', 'truenas-acl', 'nfs-maproot', 'mounts', 'ollama']);
});

test('diagnostic gate reports all failures and preserves details without starting setup', async () => {
  const calls = [];
  const checks = {
    'truenas-user': async () => { calls.push('user'); return { ok: true }; },
    'truenas-acl': async () => { calls.push('acl'); return { ok: false, datasets: [{ name: 'pool/data', ok: false, reason: 'acl' }] }; },
    'nfs-maproot': async () => { calls.push('nfs'); return { ok: false, reason: 'ssh' }; }
  };
  const results = await evaluateGates('install', checks, { stopOnFailure: false });
  assert.deepEqual(calls, ['user', 'acl', 'nfs']);
  assert.equal(results.length, 3);
  assert.deepEqual(results[1].datasets, [{ name: 'pool/data', ok: false, reason: 'acl' }]);
  assert.equal(results[2].reason, 'ssh');
});
