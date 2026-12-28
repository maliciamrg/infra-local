import React, { useEffect, useState } from 'react';
import axios from 'axios';

function Setup({ socket, onShowConsole }) {
  const [steps, setSteps] = useState([]);
  const [running, setRunning] = useState(null);
  const [dryRun, setDryRun] = useState(true);
  const [message, setMessage] = useState(null);
  const [preflight, setPreflight] = useState(null);
  const [preflightError, setPreflightError] = useState(false);

  const checkPreflight = () =>
    axios.get('/api/setup/preflight').then((r) => {
      setPreflight(r.data);
      setPreflightError(false);
    }).catch(() => {
      setPreflight(null);
      setPreflightError(true);
    });

  const repair = async () => {
    setMessage(null);
    try {
      await axios.post('/api/setup/repair');
      setRunning('repair');
      onShowConsole();
    } catch (error) {
      setMessage({ ok: false, text: `❌ ${error.response?.data?.error || error.message}` });
    }
  };

  useEffect(() => {
    checkPreflight();
    axios.get('/api/setup/steps').then((r) => {
      setSteps(r.data.steps);
      setRunning(r.data.running);
    });
  }, []);

  const runAll = async () => {
    const list = steps.filter((s) => !s.windowsController && !s.unavailable);
    const action = dryRun ? 'dry-run' : 'RUN';
    if (!window.confirm(`${action} all steps in order, stopping at the first failure:\n${list.map((s) => `- ${s.label} (${s.target})`).join('\n')}\n\nContinue?`)) return;
    setMessage(null);
    try {
      await axios.post('/api/setup/run-all', { check: dryRun });
      setRunning('run-all');
      onShowConsole();
    } catch (error) {
      if (error.response?.data?.code === 'ANSIBLE_MISSING') checkPreflight();
      setMessage({ ok: false, text: `❌ ${error.response?.data?.error || error.message}` });
    }
  };

  useEffect(() => {
    if (!socket) return;
    const onDone = ({ id, success }) => {
      setRunning(null);
      if (id === 'repair') {
        checkPreflight();
        setMessage({ ok: success, text: success ? '✅ Ansible installed – you can run the steps now' : '❌ Automatic repair failed – see the Console tab' });
        return;
      }
      setMessage({ ok: success, text: success ? `✅ ${id} finished successfully` : `❌ ${id} failed – see the Console tab` });
    };
    socket.on('setup:done', onDone);
    return () => socket.off('setup:done', onDone);
  }, [socket]);

  const run = async (step) => {
    const action = dryRun ? 'dry-run' : 'RUN';
    const target = step.windowsController
      ? step.id === 'continue-windows'
        ? 'The Windows PC running the manager (not necessarily this browser). Creates a Continue configuration if none exists; install the IntelliJ plugin separately.'
        : 'The Windows PC running the manager (not necessarily this browser). Continue configuration may be created.'
      : `Target group: ${step.target}`;
    if (!window.confirm(`${action}: ${step.label}\n${target}\n\nContinue?`)) return;
    setMessage(null);
    try {
      await axios.post(`/api/setup/${step.id}/run`, { check: dryRun });
      setRunning(step.id);
      onShowConsole();
    } catch (error) {
      if (error.response?.data?.code === 'ANSIBLE_MISSING') checkPreflight();
      setMessage({ ok: false, text: `❌ ${error.response?.data?.error || error.message}` });
    }
  };

  return (
    <div className="dashboard">
      {preflightError && (
        <div className="dashboard-info" role="alert">
          <p>❌ Could not check Ansible. Check the manager connection and try again.</p>
          <button className="btn btn-secondary" onClick={checkPreflight}>🔄 Re-check</button>
        </div>
      )}
      {!preflight && !preflightError && <p className="app-description">⏳ Checking Ansible before enabling setup steps...</p>}
      {preflight && !preflight.ready && (
        <div className="dashboard-info">
          <h3>🔧 Ansible is not installed</h3>
          {preflight.canRepair ? (
            <p>The manager can install it for you automatically.</p>
          ) : (
            <p>{preflight.hint}</p>
          )}
          <div className="app-actions">
            {preflight.canRepair && (
              <button className="btn btn-start" disabled={!!running} onClick={repair}>
                {running === 'repair' ? '⏳ Installing...' : '🔧 Repair automatically'}
              </button>
            )}
            <button className="btn btn-secondary" onClick={checkPreflight}>🔄 Re-check</button>
          </div>
        </div>
      )}
      {preflight?.ready && preflight.mode === 'wsl' && (
        <p className="app-description">Using Ansible inside WSL.</p>
      )}
      <div className="controls">
        <label className="checkbox-label">
          <input type="checkbox" checked={dryRun} onChange={(e) => setDryRun(e.target.checked)} />
          Dry-run only (no changes, recommended first)
        </label>
        <button
          className="btn btn-primary"
          disabled={!!running || !preflight?.ready || steps.length === 0}
          onClick={runAll}
          title="Runs every step in order and stops at the first failure; the optional Windows Continue step is excluded"
        >
          {dryRun ? '🧪 Dry-run all steps' : '▶ Run all steps'}
        </button>
      </div>

      {message && <div className={`status-badge ${message.ok ? 'running' : 'stopped'}`}>{message.text}</div>}

      <div className="apps-grid">
        {steps.map((step) => (
          <div key={step.id} className="app-card">
            <div className="app-header">
              <span className="app-icon">{step.icon}</span>
              <div>
                <h3>{step.label}</h3>
                <p className="app-description">{step.description}</p>
                <p className="app-description">Target: <code>{step.target}</code></p>
                {step.unavailable && <p className="app-description">⚠️ {step.unavailable}</p>}
              </div>
            </div>
            <div className="app-actions">
              <button
                className="btn btn-start"
                disabled={!!running || !preflight?.ready || !!step.unavailable}
                onClick={() => run(step)}
              >
                {running === step.id ? '⏳ Running...' : dryRun ? '🧪 Dry-run' : '▶ Run'}
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="dashboard-info">
        <h3>💡 How it works</h3>
        <ul>
          <li>Run steps in order: <strong>Configure TrueNAS</strong>, <strong>Install</strong>, then <strong>Deploy</strong>, then 3D printer.</li>
          <li>Start with a dry-run, then untick the box to apply for real. <strong>Run all steps</strong> chains every step in order and stops at the first failure (the optional Windows Continue step is excluded).</li>
          <li>Output streams live in the <strong>Console</strong> tab.</li>
          <li>Requires <code>ansible-playbook</code> on the machine running the manager (Linux/macOS/WSL) and SSH access to the hosts.</li>
          <li>Ubuntu steps need <code>ansible/group_vars/ubuntu-server/local-secrets.yml</code> (copy the <code>.example</code> file; it is git-ignored).</li>
          <li>The optional Continue step changes the Windows PC running the manager, not the browser device or Ubuntu server. It connects directly to the configured Ubuntu host on the trusted LAN.</li>
          <li>The optional Continue step configures that same manager PC, not the browser device. Install the Continue IntelliJ plugin separately; existing configurations are not overwritten.</li>
          <li>Configure TrueNAS is additive (no deletions of datasets or data) but changes the NAS: review the dry-run first. TrueNAS backup stays unavailable here.</li>
          <li>Managed NFS exports map client root to TrueNAS root:wheel. Allow only trusted clients; use the Dashboard or Tests Maproot check after reviewing changes.</li>
        </ul>
      </div>
    </div>
  );
}

export default Setup;
