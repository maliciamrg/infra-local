import React, { useEffect, useState } from 'react';
import axios from 'axios';

const reasons = {
  runner: 'Ansible is unavailable. Check Prerequisites.',
  config: 'Cannot read the NFS configuration in the maintenance playbook.',
  inventory: 'Expected one TrueNAS host in the inventory. Check Prerequisites and inventory/hosts.yml.',
  ssh: 'Could not query NFS shares over SSH. Check TrueNAS connectivity, SSH permissions and Prerequisites.',
  response: 'TrueNAS returned an invalid NFS share list.',
  manager: 'Could not contact the manager. Check its connection and retry.'
};

export default function NfsMaprootCheck({ runSignal = 0, onFeedback }) {
  const [result, setResult] = useState(null);
  const [checking, setChecking] = useState(false);
  const check = async () => {
    setChecking(true);
    setResult(null);
    try {
      const { data } = await axios.get('/api/nfs/maproot-check');
      setResult(data);
      onFeedback?.({ type: data.ok ? 'success' : 'error', text: `${data.ok ? '✅ TrueNAS NFS mappings match.' : `❌ TrueNAS NFS check: ${reasons[data.reason] || 'Mappings are missing or differ. Review the results and TrueNAS configuration.'}`}` });
    } catch {
      setResult({ ok: false, reason: 'manager' });
      onFeedback?.({ type: 'error', text: `❌ TrueNAS NFS check: ${reasons.manager}` });
    } finally {
      setChecking(false);
    }
  };
  useEffect(() => { if (runSignal > 0) check(); }, [runSignal]);
  return (
    <section aria-label="TrueNAS NFS Maproot test">
      <button className="btn btn-secondary" onClick={check} disabled={checking}>
        {checking ? '⏳ Checking NFS Maproot...' : 'Test TrueNAS NFS Maproot'}
      </button>
      <p className="app-description">
        Reads configured export mappings from TrueNAS; it does not test client access, allowed hosts, or filesystem permissions.
        Mapping client root to root:wheel grants elevated access: restrict exports to trusted clients.
        If a mapping differs, review Configure TrueNAS in Setup and its dry-run before applying changes.
      </p>
      {result?.exports && (
        <>
          <p role={result.ok ? 'status' : 'alert'} className={result.ok ? undefined : 'server-stats-error'}>
            {result.ok ? '✅ All managed NFS mappings match.' : '❌ Some managed NFS mappings are missing or differ. Review Setup and the TrueNAS configuration.'}
            {' '}Expected {result.expectedUser}:{result.expectedGroup}.
          </p>
          <ul>{result.exports.map((item) => (
            <li key={item.path}>{item.ok ? '✅' : '❌'} <code>{item.path}</code>: {item.ambiguous ? 'multiple exports found' : item.missing ? 'export missing' : `${item.user || '(unset)'}:${item.group || '(unset)'}`}</li>
          ))}</ul>
        </>
      )}
      {result && !result.exports && <p role="alert" className="server-stats-error">❌ {reasons[result.reason] || reasons.response}</p>}
    </section>
  );
}
