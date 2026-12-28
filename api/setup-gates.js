export const GATES_BY_STEP = {
  'truenas-maintenance': [],
  install: ['truenas-user', 'truenas-acl', 'nfs-maproot'],
  'install-ollama': ['truenas-user', 'truenas-acl', 'nfs-maproot', 'mounts'],
  'deploy-apps': ['truenas-user', 'truenas-acl', 'nfs-maproot', 'mounts', 'ollama'],
  '3d-printer': ['truenas-user', 'truenas-acl', 'nfs-maproot', 'mounts', 'ollama'],
  'continue-windows': ['truenas-user', 'truenas-acl', 'nfs-maproot', 'mounts', 'ollama'],
  'test-suite': ['truenas-user', 'truenas-acl', 'nfs-maproot', 'mounts', 'ollama']
};

export async function evaluateGates(stepId, checks, { stopOnFailure = true } = {}) {
  const ids = GATES_BY_STEP[stepId];
  if (!ids) return [{ id: 'configuration', ok: false }];
  const results = [];
  for (const id of ids) {
    try {
      const result = await checks[id]();
      results.push({ id, ...result, ok: result?.ok === true });
    } catch (error) {
      console.error(`Quality gate ${id} failed:`, error.message);
      results.push({ id, ok: false, reason: 'error' });
    }
    if (stopOnFailure && !results.at(-1).ok) break;
  }
  return results;
}
