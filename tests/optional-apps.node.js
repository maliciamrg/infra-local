import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import YAML from 'yaml';
import { OPTIONAL_APPS, DEPLOYABLE_APPS, optionalApp, parsePublishedPort, validDeploymentSelection } from '../api/optional-apps.js';

test('deployment selections are non-empty, unique and restricted to the catalog', () => {
  assert.equal(DEPLOYABLE_APPS.length, 17);
  assert.equal(validDeploymentSelection(DEPLOYABLE_APPS.map((app) => app.name)), true);
  for (const invalid of [undefined, [], ['frigate', 'frigate'], ['../jenkins'], ['watchtower'], ['toString'], [1]]) {
    assert.equal(validDeploymentSelection(invalid), false);
  }
});

test('batch deployment allowlist matches the manager catalog', async () => {
  const plays = YAML.parse(await readFile(new URL('../ansible/playbooks/deploy-selected.yml', import.meta.url), 'utf8'));
  assert.deepEqual([...plays[0].vars.allowed_apps].sort(), DEPLOYABLE_APPS.map((app) => app.name).sort());
});

test('only registered optional projects are allowed', () => {
  assert.equal(Object.keys(OPTIONAL_APPS).length, 16);
  for (const name of ['frigate', '../jenkins', '__proto__', 'watchtower', 'filebrowser']) {
    assert.equal(optionalApp(name), null);
  }
});

test('each optional project requires a host port and has a matching service', async () => {
  for (const name of Object.keys(OPTIONAL_APPS)) {
    const text = await readFile(new URL(`../docker/${name}/compose.yml`, import.meta.url), 'utf8');
    const env = await readFile(new URL(`../docker/${name}/.env.example`, import.meta.url), 'utf8');
    const compose = YAML.parse(text);
    const service = Object.values(compose.services).find((item) => item.container_name === name);
    assert.ok(service, name);
    assert.equal(service.restart, 'unless-stopped', name);
    assert.match(service.ports.join(' '), name === 'paperless' ? /\$\{APP_PORT:-/ : /\$\{APP_PORT:\?/);
    assert.match(env, /^APP_PORT=$/m);
  }
});

test('Paperless retains a local named PostgreSQL volume and requires explicit port', async () => {
  const compose = YAML.parse(await readFile(new URL('../docker/paperless/compose.yml', import.meta.url), 'utf8'));
  assert.ok(compose.services.db.volumes.includes('postgresdata:/var/lib/postgresql/data'));
  assert.ok(compose.volumes.postgresdata !== undefined);
  assert.match(compose.services.webserver.ports[0], /PAPERLESS_PORT:\?/);
});

test('published ports accept only unambiguous wildcard bindings', () => {
  assert.equal(parsePublishedPort('0.0.0.0:12345\n[::]:12345\n'), 12345);
  assert.equal(parsePublishedPort('127.0.0.1:12345\n'), null);
  assert.equal(parsePublishedPort('0.0.0.0:1\n[::]:2\n'), null);
  assert.equal(parsePublishedPort('0.0.0.0:65536'), null);
  assert.equal(parsePublishedPort(''), null);
});
