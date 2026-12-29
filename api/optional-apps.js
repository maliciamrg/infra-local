export const OPTIONAL_APPS = Object.freeze({
  jenkins: { label: 'Jenkins', internalPort: 8080 },
  dashy: { label: 'Dashy', internalPort: 8080 },
  'double-take': { label: 'Double Take', internalPort: 3000 },
  duplicati: { label: 'Duplicati', internalPort: 8200 },
  emby: { label: 'Emby', internalPort: 8096 },
  'firefly-iii': { label: 'Firefly III', internalPort: 8080 },
  gatus: { label: 'Gatus', internalPort: 8080 },
  immich: { label: 'Immich', internalPort: 2283 },
  paperless: { label: 'Paperless-ngx', internalPort: 8000 },
  'paperless-ai': { label: 'Paperless AI', internalPort: 3000 },
  thunderbird: { label: 'Thunderbird', internalPort: 3001, protocol: 'https' },
  sickchill: { label: 'SickChill', internalPort: 8081 },
  transmission: { label: 'Transmission', internalPort: 9091 },
  nzbget: { label: 'NZBGet', internalPort: 6789 },
  filebot: { label: 'FileBot', internalPort: 5800 },
  'mqtt-explorer': { label: 'MQTT Explorer', internalPort: 4000 }
});

export function optionalApp(name) {
  return Object.hasOwn(OPTIONAL_APPS, name) ? OPTIONAL_APPS[name] : null;
}

export const DEPLOYABLE_APPS = Object.freeze([
  { name: 'frigate', label: 'Frigate' },
  ...Object.entries(OPTIONAL_APPS).map(([name, info]) => ({ name, label: info.label }))
]);

export function validDeploymentSelection(apps) {
  const allowed = new Set(DEPLOYABLE_APPS.map((app) => app.name));
  return Array.isArray(apps) && apps.length > 0 &&
    apps.every((app) => typeof app === 'string' && allowed.has(app)) &&
    new Set(apps).size === apps.length;
}

export function parsePublishedPort(output) {
  const ports = output.trim().split(/\r?\n/).filter(Boolean).map((line) => {
    const match = line.match(/^(?:0\.0\.0\.0|\[::\]|::):(\d+)$/);
    return match ? Number(match[1]) : 0;
  });
  if (!ports.length || ports.some((port) => port < 1 || port > 65535 || port !== ports[0])) return null;
  return ports[0];
}
