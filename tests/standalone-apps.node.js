import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STANDALONE_APPS, standaloneActionCommand } from '../api/standalone-apps.js';

test('Ollama controls use the native service', () => {
  assert.equal(STANDALONE_APPS.ollama.kind, 'systemd');
  for (const action of ['start', 'stop', 'restart']) {
    assert.equal(standaloneActionCommand('ollama', action), `systemctl ${action} ollama`);
  }
  assert.equal(standaloneActionCommand('ollama', 'logs'), 'journalctl -u ollama -n 100 --no-pager');
});

test('Portainer remains a standalone Docker container and unlisted actions are rejected', () => {
  assert.equal(STANDALONE_APPS.portainer.kind, 'docker');
  assert.equal(standaloneActionCommand('portainer', 'restart'), 'docker restart portainer');
  assert.equal(standaloneActionCommand('portainer', 'logs'), 'docker logs --tail 100 portainer');
  for (const [name, action] of [['ollama', 'remove'], ['unknown', 'start'], ['__proto__', 'start'], ['ollama', 'constructor']]) {
    assert.equal(standaloneActionCommand(name, action), null);
  }
});
