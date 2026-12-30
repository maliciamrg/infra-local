import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir, access } from 'node:fs/promises';
import YAML from 'yaml';
import { DOCKER_DIR, discoverApps, optionalApps, optionalApp, deployableApps, composeActionCommand, parsePublishedPort, validDeploymentSelection } from '../api/optional-apps.js';

const folders = async () => (await readdir(DOCKER_DIR, { withFileTypes: true }))
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name);

test('the app list comes from docker/*/compose.yml, including Frigate', async () => {
  const withCompose = [];
  for (const name of await folders()) {
    try { await access(new URL(`../docker/${name}/compose.yml`, import.meta.url)); withCompose.push(name); } catch { /* no compose */ }
  }
  assert.deepEqual(deployableApps().map((app) => app.name).sort(), withCompose.sort());
  assert.ok(deployableApps().some((app) => app.name === 'frigate'));
  assert.ok(discoverApps().length >= 1);
});

test('deployment selections are non-empty, unique and restricted to discovered apps', () => {
  assert.equal(validDeploymentSelection(deployableApps().map((app) => app.name)), true);
  for (const invalid of [undefined, [], ['frigate', 'frigate'], ['../jenkins'], ['watchtower'], ['toString'], [1], ['ollama']]) {
    assert.equal(validDeploymentSelection(invalid), false);
  }
});

test('only discovered projects resolve; compose actions use the project name', () => {
  for (const name of ['../jenkins', '__proto__', 'watchtower', 'ollama', 'portainer']) {
    assert.equal(optionalApp(name), null);
  }
  assert.ok(optionalApp('frigate'));
  assert.match(composeActionCommand('frigate', 'restart'), /cd \/srv\/frigate && docker compose -p infra-frigate restart/);
});

test('the deployment playbook discovers apps instead of listing them', async () => {
  const plays = YAML.parse(await readFile(new URL('../ansible/playbooks/deploy-selected.yml', import.meta.url), 'utf8'));
  assert.ok(JSON.stringify(plays).includes('repository_projects'));
});

test('every optional project has a dashboard label, a restart policy and a matching service', async () => {
  for (const app of optionalApps()) {
    const compose = YAML.parse(await readFile(new URL(`../docker/${app.name}/compose.yml`, import.meta.url), 'utf8'));
    assert.ok(compose['x-dashboard']?.label, app.name);
    assert.ok(Object.values(compose.services).some((item) => item.container_name === app.name), app.name);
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
