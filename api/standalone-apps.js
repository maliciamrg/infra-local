export const STANDALONE_APPS = Object.freeze({
  portainer: { kind: 'docker' },
  ollama: { kind: 'systemd' }
});

export function standaloneActionCommand(name, action) {
  if (!Object.hasOwn(STANDALONE_APPS, name)) return null;
  const verbs = { start: 'start', stop: 'stop', restart: 'restart', logs: 'logs --tail 100' };
  if (!Object.hasOwn(verbs, action)) return null;
  if (STANDALONE_APPS[name].kind === 'systemd') {
    return action === 'logs'
      ? `journalctl -u ${name} -n 100 --no-pager`
      : `systemctl ${action} ${name}`;
  }
  return `docker ${verbs[action]} ${name}`;
}
