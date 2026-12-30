import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';

export const DOCKER_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'docker');
const NAME_PATTERN = /^[a-z][a-z0-9-]{0,40}$/;
// Managed outside the docker/ projects (see standalone-apps.js).
const RESERVED_NAMES = new Set(['ollama', 'portainer']);

function titleize(name) {
  return name.split('-').map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
}

// First container port of the primary service, in short or long Compose syntax.
function primaryContainerPort(name, compose) {
  const services = Object.values(compose?.services || {});
  const service = services.find((item) => item?.container_name === name) || services[0];
  const first = service?.ports?.[0];
  if (first === undefined) return null;
  const port = typeof first === 'object' ? Number(first.target) : Number(String(first).split('/')[0].split(':').pop());
  return Number.isInteger(port) && port > 0 ? port : null;
}

// Every docker/<name>/compose.yml is an optional application; metadata comes from its x-dashboard block.
export function discoverApps(dockerDir = DOCKER_DIR) {
  let entries;
  try {
    entries = readdirSync(dockerDir, { withFileTypes: true });
  } catch {
    return [];
  }
  const apps = [];
  for (const entry of entries) {
    if (!entry.isDirectory() || !NAME_PATTERN.test(entry.name) || RESERVED_NAMES.has(entry.name)) continue;
    let compose;
    try {
      compose = YAML.parse(readFileSync(path.join(dockerDir, entry.name, 'compose.yml'), 'utf8'));
    } catch {
      continue;
    }
    if (!compose?.services) continue;
    const meta = compose['x-dashboard'] || {};
    apps.push({
      name: entry.name,
      label: meta.label || titleize(entry.name),
      icon: meta.icon || '📦',
      internalPort: primaryContainerPort(entry.name, compose),
      protocol: meta.protocol === 'https' ? 'https' : 'http'
    });
  }
  return apps.sort((a, b) => a.name.localeCompare(b.name));
}

export function optionalApps() {
  return discoverApps();
}

export function optionalApp(name) {
  return typeof name === 'string' ? optionalApps().find((app) => app.name === name) || null : null;
}

export function deployableApps() {
  return optionalApps().map(({ name, label }) => ({ name, label }));
}

export function validDeploymentSelection(apps) {
  const allowed = new Set(optionalApps().map((app) => app.name));
  return Array.isArray(apps) && apps.length > 0 &&
    apps.every((app) => typeof app === 'string' && allowed.has(app)) &&
    new Set(apps).size === apps.length;
}

const COMPOSE_ACTIONS = Object.freeze({
  start: 'up -d',
  stop: 'stop',
  restart: 'restart',
  logs: 'logs --tail 100'
});

// Remote command for a deployed project under /srv/<name>; null for unknown apps or actions.
export function composeActionCommand(name, action) {
  if (!optionalApp(name) || !Object.hasOwn(COMPOSE_ACTIONS, action)) return null;
  return `cd /srv/${name} && docker compose -p infra-${name} ${COMPOSE_ACTIONS[action]}`;
}

// Host port published for a container port in `docker ps` Ports output.
export function publishedPortFromPs(ports, containerPort) {
  if (!ports || !containerPort) return null;
  const match = String(ports).match(new RegExp(`(?:0\\.0\\.0\\.0|\\[::\\]|::):(\\d+)->${containerPort}/tcp`));
  return match ? Number(match[1]) : null;
}

export function parsePublishedPort(output) {
  const ports = output.trim().split(/\r?\n/).filter(Boolean).map((line) => {
    const match = line.match(/^(?:0\.0\.0\.0|\[::\]|::):(\d+)$/);
    return match ? Number(match[1]) : 0;
  });
  if (!ports.length || ports.some((port) => port < 1 || port > 65535 || port !== ports[0])) return null;
  return ports[0];
}
