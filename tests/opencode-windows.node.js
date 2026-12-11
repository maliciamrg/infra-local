import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, unlinkSync, rmdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../ansible/scripts/install-opencode-windows.ps1', import.meta.url));

test('creates an idempotent Ollama configuration without replacing existing files', { skip: process.platform !== 'win32' }, () => {
  const directory = mkdtempSync(path.join(tmpdir(), 'opencode-ansible-test-'));
  const json = path.join(directory, 'opencode.json');
  const jsonc = path.join(directory, 'opencode.jsonc');
  const run = (action) => spawnSync('powershell.exe', [
    '-NoProfile', '-NonInteractive', '-File', script, '-Action', action, '-ConfigPath', json
  ], { encoding: 'utf8' });
  try {
    assert.equal(run('configure').status, 0);
    const first = readFileSync(json, 'utf8');
    const provider = JSON.parse(first).provider.ollama;
    assert.equal(provider.options.baseURL, 'http://127.0.0.1:11434/v1');
    assert.deepEqual(Object.keys(provider.models).sort(), ['qwen2.5-coder:7b', 'qwen3:8b']);
    assert.equal(JSON.parse(run('status').stdout).configured, true);
    assert.equal(run('configure').status, 0);
    assert.equal(readFileSync(json, 'utf8'), first);

    writeFileSync(json, '{"other":"preserve"}');
    assert.notEqual(run('configure').status, 0);
    assert.equal(readFileSync(json, 'utf8'), '{"other":"preserve"}');
    unlinkSync(json);
    writeFileSync(jsonc, '{ "other": true }');
    assert.notEqual(run('configure').status, 0);
    assert.equal(readFileSync(jsonc, 'utf8'), '{ "other": true }');
  } finally {
    for (const file of [json, jsonc]) {
      try { unlinkSync(file); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    }
    rmdirSync(directory);
  }
});
