import React, { useState, useEffect } from 'react';
import axios from 'axios';
import ServerStats from './ServerStats';
import OllamaModels from './OllamaModels';
import ContinueCheck from './ContinueCheck';
import MountsCheck from './MountsCheck';
import NfsMaprootCheck from './NfsMaprootCheck';
import TrueNasDavidChecks from './TrueNasDavidChecks';

function Dashboard({ appStatus, onRefresh, loading, onGoToSetup }) {
  const [executing, setExecuting] = useState(null);
  const [host, setHost] = useState(window.location.hostname);
  const [creds, setCreds] = useState({});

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

  const apps = [
    {
      name: 'frigate',
      label: 'Frigate (Video Surveillance)',
      icon: '📹',
      description: 'AI-powered video surveillance and object detection',
      port: '8971',
      protocol: 'https',
      credentials: true
    },
    {
      name: 'ollama',
      label: 'Ollama (Local LLM)',
      icon: '🤖',
      description: 'Run large language models locally',
      port: '11434',
      loginNote: 'No login: open API, native service on the server. Keep it on the trusted LAN.'
    },
    {
      name: 'paperless',
      label: 'Paperless-ngx (Document Management)',
      icon: '📄',
      description: 'Manage and OCR your documents',
      port: '8010',
      credentials: true
    },
    {
      name: 'portainer',
      label: 'Portainer (Container Management)',
      icon: '🐳',
      description: 'Manage Docker containers, images, volumes and networks',
      port: '9443',
      protocol: 'https',
      loginNote: 'Login is the admin account you created in Portainer (not stored here).'
    }
  ];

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
      <section className="dashboard-info">
        <h3>Ubuntu network mounts</h3>
        <MountsCheck />
      </section>
      <section className="dashboard-info">
        <h3>TrueNAS NFS Maproot</h3>
        <NfsMaprootCheck />
      </section>
      <section className="dashboard-info">
        <h3>TrueNAS user and dataset ACLs</h3>
        <TrueNasDavidChecks />
      </section>

      <div className="apps-grid">
        {apps.map((app) => (
          <div key={app.name} className={`app-card status-${appStatus[app.name] ? 'running' : 'stopped'}`}>
            <div className="app-header">
              <span className="app-icon">{app.icon}</span>
              <div>
                <h3>{app.label}</h3>
                <p className="app-description">{app.description}</p>
              </div>
            </div>

            <div className="app-status">
              <div className={`status-badge ${appStatus[app.name] ? 'running' : 'stopped'}`}>
                {appStatus[app.name] ? '● Running' : '● Stopped'}
              </div>
              {appStatus[app.name] && (
                <a href={`${app.protocol || 'http'}://${host}:${app.port}`} target="_blank" rel="noopener noreferrer" className="app-link">
                  Open → {host}:{app.port}
                </a>
              )}
            </div>

            {app.loginNote && <p className="app-description">🔑 {app.loginNote}</p>}
            {app.name === 'ollama' && (
              <>
                <OllamaModels />
                <ContinueCheck />
                <button className="btn btn-secondary" onClick={onGoToSetup}>
                  💻 Set up Continue on the manager PC
                </button>
              </>
            )}
            {app.credentials && (
              <div className="app-credentials">
                <button className="btn btn-secondary" onClick={() => toggleCredentials(app.name)}>
                  {creds[app.name] ? '🙈 Hide login' : '🔑 Show login'}
                </button>
                {creds[app.name]?.found && (
                  <div>
                    <p>User: <code>{creds[app.name].username}</code></p>
                    <p>Password: <code>{creds[app.name].password}</code></p>
                    {app.credentialsHint && <p className="app-description">{app.credentialsHint}</p>}
                  </div>
                )}
                {creds[app.name] && !creds[app.name].found && (
                  <p className="app-description">{creds[app.name].note}</p>
                )}
              </div>
            )}

            <div className="app-actions">
              <button
                className="btn btn-start"
                onClick={() => executeAction(app.name, 'start')}
                disabled={appStatus[app.name] || executing === `${app.name}-start`}
              >
                {executing === `${app.name}-start` ? '⏳ Starting...' : '▶ Start'}
              </button>
              <button
                className="btn btn-restart"
                onClick={() => executeAction(app.name, 'restart')}
                disabled={!appStatus[app.name] || executing === `${app.name}-restart`}
              >
                {executing === `${app.name}-restart` ? '⏳ Restarting...' : '🔄 Restart'}
              </button>
              <button
                className="btn btn-stop"
                onClick={() => executeAction(app.name, 'stop')}
                disabled={!appStatus[app.name] || executing === `${app.name}-stop`}
              >
                {executing === `${app.name}-stop` ? '⏳ Stopping...' : '⏹ Stop'}
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="dashboard-info">
        <h3>💡 Quick Tips</h3>
        <ul>
          <li>Use the <strong>Start</strong> button to launch an application</li>
          <li>Use <strong>Restart</strong> to reload an application safely</li>
          <li>Use <strong>Stop</strong> to shut down an application</li>
          <li>Click the application link to access its web interface</li>
          <li>Go to <strong>Setup &amp; Tests</strong> to run automated tests</li>
        </ul>
      </div>
    </div>
  );
}

export default Dashboard;
