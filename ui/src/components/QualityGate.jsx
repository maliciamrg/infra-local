import React, { useState } from 'react';
import axios from 'axios';
import TrueNasAclHelp, { aclHelpSteps, hasAclMismatch } from './TrueNasAclHelp';

const checks = {
  'truenas-user': {
    label: 'TrueNAS david user',
    failure: 'Check that david exists on TrueNAS and that the manager can query it.'
  },
  'truenas-acl': {
    label: 'TrueNAS dataset ACLs',
    failure: 'Review the listed dataset ACLs in TrueNAS; check the david user and its primary group, SSH access and permissions, then retry.'
  },
  'nfs-maproot': {
    label: 'TrueNAS NFS Maproot',
    failure: 'Review the configured NFS exports and Maproot mappings in TrueNAS.'
  },
  mounts: {
    label: 'Ubuntu network mounts',
    failure: 'Check Ubuntu SSH access, fstab, TrueNAS connectivity and the listed mounts.'
  },
  ollama: {
    label: 'Ollama connection from the manager',
    failure: 'Check UBUNTU_HOST, Ollama and the trusted LAN firewall.'
  }
};

function describe(result) {
  const failedItems = [
    ...(result.datasets || []).filter((item) => !item.ok).map((item) => `${item.name}: ${item.reason || 'ACL mismatch'}`),
    ...(result.exports || []).filter((item) => !item.ok).map((item) => `${item.path}: ${item.missing ? 'missing' : item.ambiguous ? 'multiple exports' : 'mapping differs'}`),
    ...(result.mounts || []).filter((item) => !item.mounted).map((item) => `${item.path}: not mounted`)
  ];
  return [result.reason, ...failedItems].filter(Boolean).join('; ');
}

export default function QualityGate({ step, onFeedback }) {
  const [result, setResult] = useState(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');

  const run = async () => {
    setRunning(true);
    setError('');
    setResult(null);
    onFeedback({ type: 'info', text: `⏳ ${step.gateLabel}: checking prerequisites for ${step.label}...` });
    try {
      const { data } = await axios.get(`/api/setup/gates/${encodeURIComponent(step.id)}`);
      setResult(data);
      for (const check of data.checks) {
        const info = checks[check.id];
        const detail = describe(check);
        onFeedback({
          type: check.ok ? 'success' : 'error',
          text: `${check.ok ? '✅' : '❌'} ${info?.label || check.id}${detail ? ` (${detail})` : ''}.${check.ok ? '' : ` ${info?.failure || 'Review the check and retry.'}`}`
        });
        if (check.id === 'truenas-acl' && hasAclMismatch(check)) {
          onFeedback({ type: 'info', text: `Quick how-to: review dataset ACLs\n${aclHelpSteps.map((item, index) => `${index + 1}. ${item}`).join('\n')}` });
        }
      }
    } catch (requestError) {
      const text = requestError.response?.data?.error || 'Could not run the quality gate. Check the manager connection and retry.';
      setError(text);
      onFeedback({ type: 'error', text: `❌ ${step.gateLabel}: ${text}` });
    } finally {
      setRunning(false);
    }
  };

  return (
    <section className="quality-gate" aria-label={step.gateLabel}>
      <h3>{step.gateLabel}</h3>
      <p className="app-description">
        Read-only checks before {step.label}: {step.gates.map((id) => checks[id]?.label || id).join(', ')}.
        {step.gates.includes('mounts') && ' Checking mounts can trigger automounts.'}
        {' '}This is a snapshot. {step.finalTest
          ? 'The standalone test suite does not enforce this gate.'
          : 'Setup checks again when run.'}
      </p>
      {step.gates.includes('truenas-acl') && (
        <p className="app-description">
          The ACL check expects trivial POSIX ACLs on configured dataset roots, owned by david:david using the user’s primary group,
          with owner and group rwx and other r-x. Other users can read and traverse the dataset root.
          It does not verify share access, effective permissions, existing children or special mode bits.
        </p>
      )}
      <button className="btn btn-secondary" onClick={run} disabled={running}>
        {running ? '⏳ Checking...' : `▶ Run ${step.gateLabel}`}
      </button>
      {error && <p role="alert" className="server-stats-error">❌ {error}</p>}
      {result && (
        <div role={result.ok ? 'status' : 'alert'} className="gate-results">
          <strong>{result.ok ? '✅ All checks passed.' : '❌ Some checks failed. Resolve the issues and retry.'}</strong>
          <ul>
            {result.checks.map((check) => (
              <li key={check.id}>
                {check.ok ? '✅' : '❌'} {checks[check.id]?.label || check.id}
                {!check.ok && <>: {describe(check) || 'check failed'}. {checks[check.id]?.failure || 'Review the check and retry.'}</>}
              </li>
            ))}
          </ul>
          {result.checks.some((check) => check.id === 'truenas-acl' && hasAclMismatch(check)) && <TrueNasAclHelp />}
        </div>
      )}
    </section>
  );
}
