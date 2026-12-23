import http from 'http';
import { parseOllamaModels } from './ollama-models.js';

export function checkLocalOllama({ host, port = 11434, timeoutMs = 5000 } = {}) {
  return new Promise((resolve) => {
    let finished = false;
    const finish = (result) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      resolve(result);
    };
    const request = http.get({ hostname: host, port, path: '/api/tags', agent: false }, (response) => {
      if (response.statusCode !== 200) {
        response.resume();
        return finish({ ok: false, reason: 'response' });
      }
      let output = '';
      response.setEncoding('utf8');
      response.on('data', (chunk) => {
        output += chunk;
        if (output.length > 1024 * 1024) {
          finish({ ok: false, reason: 'response' });
          response.destroy();
        }
      });
      response.on('error', () => finish({ ok: false, reason: 'response' }));
      response.on('end', () => {
        try {
          const models = parseOllamaModels(output);
          finish({ ok: true, modelCount: models.length });
        } catch {
          finish({ ok: false, reason: 'response' });
        }
      });
    });
    const timer = setTimeout(() => {
      finish({ ok: false, reason: 'timeout' });
      request.destroy();
    }, timeoutMs);
    request.on('error', (error) => finish({
      ok: false,
      reason: error.code === 'ECONNREFUSED' ? 'refused' : 'connection'
    }));
  });
}
