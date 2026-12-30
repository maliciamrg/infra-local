import React, { useState, useEffect } from 'react';
import axios from 'axios';
import ServerStats from './ServerStats';
import OllamaModels from './OllamaModels';

const CREDENTIAL_APPS = ['frigate', 'paperless'];

function Dashboard({ appStatus, onRefresh, loading, onGoToSetup }) {
  const [executing, setExecuting] = useState(null);
  const [host, setHost] = useState('');
  const [creds, setCreds] = useState({});
  const [apps, setApps] = useState([]);
  const [error, setError] = useState('');

  const loadApps = () =>
    axios.get('/api/dashboard')
      .then((res) => { setApps(res.data?.apps || []); setError(''); })
      .catch(() => setError('Could not read the application list from the API.'));

  useEffect(() => { loadApps(); }, [appStatus]);

  const toggleCredentials = async (appName) => {
    if (creds[appName]) {
      setCreds((c) => ({ ...c, [appName]: null }));
      return;
    }
    try {
      const res = await axios.get(`/api/app/${appName}/credentials`);
      setCreds((c) => ({ ...c, [appName]: res.data }));
    } catch (error) {
      setCreds((c) => ({ ...c, [appName]: { found: false, note: 'Could not read credentials from the server.' } }));
    }
  };
  useEffect(() => {
    axios.get('/api/config')
      .then((res) => res.data?.ubuntu_host && setHost(res.data.ubuntu_host))
      .catch(() => {});
  }, []);

  const executeAction = async (appName, action) => {
    setExecuting(`${appName}-${action}`);
    try {
      await axios.post(`/api/app/${appName}/${action}`);
      setTimeout(() => onRefresh(), 1500);
    } catch (error) {
      console.error(`Failed to ${action} ${appName}:`, error);
    } finally {
      setExecuting(null);
    }
  };

  if (loading) {
    return <div className="loading">Loading application status...</div>;
  }

  return (
    <div className="dashboard">
      <div className="controls">
        <button className="btn btn-secondary" onClick={onRefresh}>
          🔄 Refresh Status
        </button>
        <button className="btn btn-secondary" onClick={onGoToSetup}>
          Open setup quality gates
        </button>
      </div>

      <ServerStats />

      {error && <p className="error">{error}</p>}

      <div className="apps-grid">
        {apps.map((app) => {
          const running = app.state === 'running';
          const deployed = app.state !== 'not-deployed';
          const url = host && app.port ? `${app.protocol || 'http'}://${host}:${app.port}` : null;
          const busy = (action) => executing === `${app.name}-${action}`;
          return (
            <div key={app.name} className={`app-card status-${running ? 'running' : 'stopped'}`} data-app={app.name}>
              <div className="app-header">
                <span className="app-icon">{app.icon}</span>
                <h3>{app.label}</h3>
              </div>

              <div className="app-status">
                <div className={`status-badge ${running ? 'running' : 'stopped'}`}>
                  {running ? '● Running' : deployed ? '● Stopped' : '○ Not deployed'}
                </div>
                {running && url && (
                  <a href={url} target="_blank" rel="noopener noreferrer" className="app-link">
                    Open → {host}:{app.port}
                  </a>
                )}
              </div>

              {!deployed && (
                <p className="app-description">
                  Deploy it from <button className="link-button" onClick={onGoToSetup}>Setup</button> (optional applications).
                </p>
              )}
              {app.loginNote && <p className="app-description">🔑 {app.loginNote}</p>}
              {app.name === 'ollama' && (
                <>
                  <OllamaModels />
                  <button className="btn btn-secondary" onClick={onGoToSetup}>
                    💻 Set up Continue on the manager PC
                  </button>
                </>
              )}
              {CREDENTIAL_APPS.includes(app.name) && deployed && (
                <div className="app-credentials">
                  <button className="btn btn-secondary" onClick={() => toggleCredentials(app.name)}>
                    {creds[app.name] ? '🙈 Hide login' : '🔑 Show login'}
                  </button>
                  {creds[app.name]?.found && (
                    <div>
                      <p>User: <code>{creds[app.name].username}</code></p>
                      <p>Password: <code>{creds[app.name].password}</code></p>
                    </div>
                  )}
                  {creds[app.name] && !creds[app.name].found && (
                    <p className="app-description">{creds[app.name].note}</p>
                  )}
                </div>
              )}

              <div className="app-actions">
                <button className="btn btn-start" onClick={() => executeAction(app.name, 'start')}
                  disabled={!deployed || running || busy('start')}>
                  {busy('start') ? '⏳' : '▶ Start'}
                </button>
                <button className="btn btn-restart" onClick={() => executeAction(app.name, 'restart')}
                  disabled={!running || busy('restart')}>
                  {busy('restart') ? '⏳' : '🔄 Restart'}
                </button>
                <button className="btn btn-stop" onClick={() => executeAction(app.name, 'stop')}
                  disabled={!running || busy('stop')}>
                  {busy('stop') ? '⏳' : '⏹ Stop'}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default Dashboard;

