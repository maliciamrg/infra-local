import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseOllamaModels } from '../api/ollama-models.js';

test('lists the actual installed Ollama models', () => {
  assert.deepEqual(parseOllamaModels('{"models":[{"name":"qwen2.5-coder:7b"},{"name":"qwen3:8b"},{"name":"custom:latest"}]}'),
    ['qwen2.5-coder:7b', 'qwen3:8b', 'custom:latest']);
  assert.deepEqual(parseOllamaModels('{"models":[]}'), []);
});

test('rejects invalid Ollama responses rather than reporting an empty list', () => {
  for (const response of ['not json', '{}', '{"models":null}', '{"models":[{}]}']) {
    assert.throws(() => parseOllamaModels(response));
  }
});
