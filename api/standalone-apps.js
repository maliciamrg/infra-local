export const STANDALONE_APPS = Object.freeze({
  portainer: {
    kind: 'docker',
    label: 'Portainer',
    icon: '🐳',
    port: 9443,
    protocol: 'https',
    loginNote: 'Login is the admin account you created in Portainer (not stored here).'
  },
  ollama: {
    kind: 'systemd',
    label: 'Ollama',
    icon: '🤖',
    port: 11434,
    protocol: 'http',
    loginNote: 'No login: open API, native service on the server. Keep it on the trusted LAN.'
  }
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
