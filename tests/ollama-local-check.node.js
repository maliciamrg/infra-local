import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { checkLocalOllama } from '../api/ollama-local-check.js';

async function withServer(handler, run) {
  const server = http.createServer(handler);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    await run(server.address().port);
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
}

test('validates the Ollama response, including an empty model list', async () => {
  await withServer((req, res) => {
    assert.equal(req.url, '/api/tags');
    res.end('{"models":[]}');
  }, async (port) => {
    assert.deepEqual(await checkLocalOllama({ host: '127.0.0.1', port }), { ok: true, modelCount: 0 });
  });
});

test('reports whether the requested Continue model is installed', async () => {
  await withServer((req, res) => {
    res.end('{"models":[{"name":"qwen3:8b"},{"name":"other:latest"}]}');
  }, async (port) => {
    assert.deepEqual(await checkLocalOllama({ host: '127.0.0.1', port, targetModel: 'qwen3:8b' }), {
      ok: true, modelCount: 2, modelPresent: true
    });
    assert.deepEqual(await checkLocalOllama({ host: '127.0.0.1', port, targetModel: 'missing:latest' }), {
      ok: true, modelCount: 2, modelPresent: false
    });
  });
});

test('rejects invalid HTTP and non-Ollama responses', async () => {
  for (const [status, body] of [[500, '{}'], [200, '{}'], [200, 'not json']]) {
    await withServer((req, res) => { res.writeHead(status); res.end(body); }, async (port) => {
      assert.deepEqual(await checkLocalOllama({ host: '127.0.0.1', port }), { ok: false, reason: 'response' });
    });
  }
});

test('reports refusal and timeout', async () => {
  let closedPort;
  await withServer(() => {}, async (port) => { closedPort = port; });
  assert.deepEqual(await checkLocalOllama({ host: '127.0.0.1', port: closedPort }), { ok: false, reason: 'refused' });
  await withServer(() => {}, async (port) => {
    assert.deepEqual(await checkLocalOllama({ host: '127.0.0.1', port, timeoutMs: 100 }), { ok: false, reason: 'timeout' });
  });
});
