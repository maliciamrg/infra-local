import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTestRunner } from '../api/test-runner.js';

test('rejects concurrent runs and exposes running state until completion', async () => {
  let finish;
  const events = [];
  const runner = createTestRunner({
    execute: () => new Promise(resolve => { finish = resolve; }),
    emit: (name, data) => events.push({ name, data })
  });
  const first = runner.run();
  assert.equal(runner.status().running, true);
  assert.deepEqual(await runner.run(), { conflict: true });
  finish({ stats: { expected: 2 } });
  assert.deepEqual(await first, { results: { stats: { expected: 2 } } });
  assert.deepEqual(runner.status(), { running: false, lastError: null });
  assert.deepEqual(events.map(event => event.name), ['test:start', 'test:complete']);
});

test('persists failure status and allows a later retry', async () => {
  const events = [];
  let attempt = 0;
  const runner = createTestRunner({
    execute: async () => {
      if (++attempt === 1) throw new Error('test failure');
      return { stats: {} };
    },
    emit: (name, data) => events.push({ name, data })
  });
  const original = console.error;
  console.error = () => {};
  try {
    const failed = await runner.run();
    assert.match(failed.error, /manager logs/);
    assert.deepEqual(runner.status(), { running: false, lastError: failed.error });
    assert.equal(events.at(-1).name, 'test:error');
    await runner.run();
    assert.deepEqual(runner.status(), { running: false, lastError: null });
  } finally {
    console.error = original;
  }
});
