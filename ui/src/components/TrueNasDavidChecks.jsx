import React, { useEffect, useState } from 'react';
import axios from 'axios';

export default function TrueNasDavidChecks({ runSignal = 0, onFeedback }) {
  const [results, setResults] = useState({});
  const [running, setRunning] = useState({});
  const check = async (kind) => {
    setRunning((v) => ({ ...v, [kind]: true }));
    try {
      const { data } = await axios.get(`/api/truenas/david/${kind}`);
      setResults((v) => ({ ...v, [kind]: data }));
      onFeedback?.({ type: data.ok ? 'success' : 'error', text: `${data.ok ? '✅' : '❌'} TrueNAS david ${kind === 'user' ? 'user' : 'dataset ACL'} check: ${data.ok ? 'passed' : `${data.reason || 'failed; review the results'}; check TrueNAS connectivity and permissions, then retry`}.` });
    } catch {
      setResults((v) => ({ ...v, [kind]: { ok: false, reason: 'manager' } }));
      onFeedback?.({ type: 'error', text: '❌ TrueNAS david check: could not contact the manager. Check its connection and retry.' });
    } finally {
      setRunning((v) => ({ ...v, [kind]: false }));
    }
  };
  useEffect(() => {
    if (runSignal > 0) { check('user'); check('datasets'); }
  }, [runSignal]);
  return (
    <section aria-label="TrueNAS david checks">
      <p className="app-description">
        Read-only checks on the TrueNAS host. The ACL check requires an inheritable NFSv4 user ALLOW entry,
        or POSIX access and default user entries and masks, with read, write and execute for david
        on each dataset root in datasets_to_create. NFSv4 DENY entries and other ACL types require manual review.
        This does not prove effective access,
        verify existing children, or create users or ACLs.
      </p>
      {['user', 'datasets'].map((kind) => (
        <div key={kind}>
          <button className="btn btn-secondary" disabled={running[kind]} onClick={() => check(kind)}>
            {running[kind] ? '⏳ Checking...' : kind === 'user' ? 'Check david user' : 'Check david dataset ACLs'}
          </button>
          {results[kind] && (
            <p role={results[kind].ok ? 'status' : 'alert'} className={results[kind].ok ? undefined : 'server-stats-error'}>
              {results[kind].ok
                ? (kind === 'user' ? '✅ User david exists.' : '✅ All listed dataset ACL entries match.')
                : `❌ ${kind === 'user' ? 'Could not confirm user david' : 'Dataset ACL check did not pass'} (${results[kind].reason || 'see datasets below'}). Check TrueNAS connectivity and permissions, then review the user and ACLs in TrueNAS; retry.`}
            </p>
          )}
          {kind === 'datasets' && results.datasets?.datasets && (
            <ul>{results.datasets.datasets.map((dataset) => (
              <li key={dataset.name}>{dataset.ok ? '✅' : '❌'} <code>{dataset.name}</code>{dataset.ok ? '' : ` — ${dataset.reason}`}</li>
            ))}</ul>
          )}
        </div>
      ))}
    </section>
  );
}
