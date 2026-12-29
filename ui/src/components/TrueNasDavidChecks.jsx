import React, { useEffect, useState } from 'react';
import axios from 'axios';
import TrueNasAclHelp, { aclHelpSteps, hasAclMismatch } from './TrueNasAclHelp';

export default function TrueNasDavidChecks({ runSignal = 0, onFeedback }) {
  const [results, setResults] = useState({});
  const [running, setRunning] = useState({});
  const check = async (kind) => {
    setRunning((v) => ({ ...v, [kind]: true }));
    try {
      const { data } = await axios.get(`/api/truenas/david/${kind}`);
      setResults((v) => ({ ...v, [kind]: data }));
      onFeedback?.({ type: data.ok ? 'success' : 'error', text: `${data.ok ? '✅' : '❌'} TrueNAS david ${kind === 'user' ? 'user' : 'dataset ACL'} check: ${data.ok ? 'passed' : `${data.reason || 'failed; review the results'}; check TrueNAS connectivity and permissions, then retry`}.` });
      if (kind === 'datasets' && hasAclMismatch(data)) {
        onFeedback?.({ type: 'info', text: `Quick how-to: review dataset ACLs\n${aclHelpSteps.map((item, index) => `${index + 1}. ${item}`).join('\n')}` });
      }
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
        Read-only checks on the TrueNAS host. Each configured dataset root must have a trivial POSIX ACL,
        owned by david:david, using the user’s primary group, with owner and group rwx and other r-x. This allows other users to read
        and traverse the dataset root. The check does not verify share access, effective permissions,
        existing children or special mode bits, and does not change users or ACLs.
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
                : `❌ ${kind === 'user' ? 'Could not confirm user david' : 'Dataset ACL check did not pass'} (${results[kind].reason || 'see datasets below'}). Check TrueNAS connectivity, the david user and group, and dataset permissions; retry.`}
            </p>
          )}
          {kind === 'datasets' && results.datasets?.datasets && (
            <ul>{results.datasets.datasets.map((dataset) => (
              <li key={dataset.name}>{dataset.ok ? '✅' : '❌'} <code>{dataset.name}</code>{dataset.ok ? '' : ` — ${dataset.reason}`}</li>
            ))}</ul>
          )}
          {kind === 'datasets' && hasAclMismatch(results.datasets) && <TrueNasAclHelp />}
        </div>
      ))}
    </section>
  );
}
