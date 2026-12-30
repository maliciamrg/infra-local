import React, { useEffect, useState } from 'react';
import axios from 'axios';
import QualityGate from './QualityGate';
import OptionalApps from './OptionalApps';

function Setup({ socket, onFeedback, selectedApps, setSelectedApps }) {
  const [steps, setSteps] = useState([]);
  const [running, setRunning] = useState(null);
  const [dryRun, setDryRun] = useState(true);
  const [message, setMessage] = useState(null);
  const [preflight, setPreflight] = useState(null);
  const [preflightError, setPreflightError] = useState(false);
  const [deployableApps, setDeployableApps] = useState([]);
  const selected = selectedApps || [];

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
    } catch (error) {
      const text = `❌ ${error.response?.data?.error || error.message}`;
      setMessage({ ok: false, text });
      onFeedback({ type: 'error', text });
    }
  };

  useEffect(() => {
    checkPreflight();
    axios.get('/api/setup/steps').then((r) => {
      setSteps(r.data.steps);
      setRunning(r.data.running);
      const apps = r.data.deployableApps || [];
      setDeployableApps(apps);
      if (apps.length) {
        const names = apps.map((app) => app.name);
        setSelectedApps((current) => current === null ? names : current.filter((name) => names.includes(name)));
      }
    }).catch(() => {
      const text = '❌ Could not load setup actions. Check the manager connection and reopen Setup & Tests.';
      setMessage({ ok: false, text });
      onFeedback({ type: 'error', text });
    });
  }, []);

  const runAll = async () => {
    const list = steps.filter((s) => !s.windowsController && !s.unavailable && !s.finalTest);
    const action = dryRun ? 'dry-run' : 'RUN';
    const appLabels = deployableApps.filter((app) => selected.includes(app.name)).map((app) => app.label);
    if (!window.confirm(`${action} all steps in order, stopping at the first failure:\n${list.map((s) => `- ${s.label} (${s.target})`).join('\n')}\n\nApplications: ${appLabels.join(', ')}\n\nReal runs stop at failed quality gates. Dry-runs report gate failures and continue. Applying may recreate selected containers. Continue?`)) return;
    setMessage(null);
    try {
      await axios.post('/api/setup/run-all', { check: dryRun, apps: selected });
      setRunning('run-all');
    } catch (error) {
      if (error.response?.data?.code === 'ANSIBLE_MISSING') checkPreflight();
      const text = `❌ ${error.response?.data?.error || error.message}`;
      setMessage({ ok: false, text });
      onFeedback({ type: 'error', text });
    }
  };

  useEffect(() => {
    if (!socket) return;
    const onDone = ({ id, success, queued }) => {
      setRunning(queued ? 'run-all' : null);
      if (id === 'repair') {
        checkPreflight();
        setMessage({ ok: success, text: success ? '✅ Ansible installed – you can run the steps now' : '❌ Automatic repair failed – see the Console' });
        return;
      }
      setMessage({ ok: success, text: success ? `✅ ${id} finished successfully` : `❌ ${id} failed – see the Console` });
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
    const selection = step.id === 'deploy-apps'
      ? `\nApplications: ${deployableApps.filter((app) => selected.includes(app.name)).map((app) => app.label).join(', ')}\nApplying may recreate selected containers; repository compose.yml and .env replace the server copies (previous files are backed up). Back up existing data first.`
      : '';
    if (!window.confirm(`${action}: ${step.label}\n${target}${selection}\n\nContinue?`)) return;
    setMessage(null);
    try {
      await axios.post(`/api/setup/${step.id}/run`, {
        check: dryRun,
        ...(step.id === 'deploy-apps' ? { apps: selected } : {})
      });
      setRunning(step.id);
    } catch (error) {
      if (error.response?.data?.code === 'ANSIBLE_MISSING') checkPreflight();
      const text = `❌ ${error.response?.data?.error || error.message}`;
      setMessage({ ok: false, text });
      onFeedback({ type: 'error', text });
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
          disabled={!!running || !preflight?.ready || !deployableApps.length || !selected.length || !steps.some((s) => !s.windowsController && !s.unavailable && !s.finalTest)}
          onClick={runAll}
          title="Runs setup steps in order and stops at the first failure; tests and the optional Windows Continue step are excluded"
        >
          {dryRun ? '🧪 Dry-run all steps' : '▶ Run all steps'}
        </button>
      </div>

      {message && <div className={`status-badge ${message.ok ? 'running' : 'stopped'}`}>{message.text}</div>}

      <div className="apps-grid">
        {[...steps.filter((step) => !step.finalTest), ...steps.filter((step) => step.finalTest)].map((step) => (
          <React.Fragment key={step.id}>
          {step.gateLabel && step.gates?.length > 0 && <QualityGate step={step} onFeedback={onFeedback} />}
          {!step.finalTest && (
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
            {step.id === 'deploy-apps' && (
              <fieldset disabled={!!running}>
                <legend>Applications to deploy</legend>
                <p className="app-description">All are selected by default. Uncheck any you do not want. Each non-Frigate app is copied from docker/&lt;app&gt;/ in the repository; fill in its .env (including a free port) first. MQTT Explorer uses an old community image. See docker/README.md.</p>
                {!deployableApps.length && <p role="alert">Could not load the application list. Restart the manager and reopen Setup &amp; Tests.</p>}
                {deployableApps.map((app) => (
                  <label key={app.name} className="checkbox-label">
                    <input type="checkbox" checked={selected.includes(app.name)} onChange={(event) => {
                      const checked = event.target.checked;
                      setSelectedApps((current) => checked
                        ? [...current, app.name]
                        : current.filter((name) => name !== app.name));
                    }} />
                    {app.label}
                  </label>
                ))}
              </fieldset>
            )}
            <div className="app-actions">
              <button
                className="btn btn-start"
                disabled={!!running || !preflight?.ready || !!step.unavailable || (step.id === 'deploy-apps' && (!deployableApps.length || !selected.length))}
                onClick={() => run(step)}
              >
                {running === step.id ? '⏳ Running...' : dryRun ? '🧪 Dry-run' : '▶ Run'}
              </button>
            </div>
          </div>
          )}
          </React.Fragment>
        ))}
      </div>

      <OptionalApps />
      <details className="dashboard-info">
        <summary>💡 How setup and quality gates work</summary>
        <ul>
          <li>Run steps in order: <strong>Configure TrueNAS</strong>, <strong>Install</strong>, then <strong>Deploy</strong>, then 3D printer.</li>
          <li>Start with a dry-run, then untick the box to apply for real. <strong>Run all steps</strong> chains setup steps in order and stops at the first failure (tests and the optional Windows Continue step are excluded).</li>
          <li>Output streams live in the <strong>Console</strong>.</li>
          <li>Requires <code>ansible-playbook</code> on the machine running the manager (Linux/macOS/WSL) and SSH access to the hosts.</li>
          <li>Ubuntu steps need <code>ansible/group_vars/ubuntu-server/local-secrets.yml</code> (copy the <code>.example</code> file; it is git-ignored).</li>
          <li>The optional Continue step changes the Windows PC running the manager, not the browser device or Ubuntu server. It connects directly to the configured Ubuntu host on the trusted LAN.</li>
          <li>The optional Continue step configures that same manager PC, not the browser device. Install the Continue IntelliJ plugin separately; existing configurations are not overwritten.</li>
          <li>Configure TrueNAS is additive (no deletions of datasets or data) but changes the NAS: review the dry-run first. TrueNAS backup stays unavailable here.</li>
          <li>Managed NFS exports map client root to TrueNAS root:wheel. Allow only trusted clients; use the Dashboard or Tests Maproot check after reviewing changes.</li>
          <li>After Configure TrueNAS, check david, dataset ACLs and NFS Maproot before Ubuntu setup. Ubuntu mounts gate Ollama; Ollama connectivity gates deployment and printer setup. Individual runs and Run all enforce these checks on the server.</li>
          <li>Run the quality gate button before each action to see every check and its failures. Results are snapshots, and setup checks again before making changes.</li>
          <li>Dry-runs report gate failures but continue. Run the Playwright suite separately under Test actions.</li>
          <li>Deploy applications and Run all use the checked application list. Projects are copied from the repository to the server; validation does not guarantee deployment will succeed, and a later failure can leave earlier apps deployed.</li>
        </ul>
      </details>
    </div>
  );
}

export default Setup;
