import React, { useState, useEffect } from 'react';
import axios from 'axios';

function Dashboard({ appStatus, onRefresh, loading }) {
  const [executing, setExecuting] = useState(null);
  const [host, setHost] = useState(window.location.hostname);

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
      protocol: 'https'
    },
    {
      name: 'ollama',
      label: 'Ollama (Local LLM)',
      icon: '🤖',
      description: 'Run large language models locally',
      port: '11434'
    },
    {
      name: 'paperless',
      label: 'Paperless-ngx (Document Management)',
      icon: '📄',
      description: 'Manage and OCR your documents',
      port: '8000'
    },
    {
      name: 'rancher',
      label: 'Rancher (Container Management)',
      icon: '🐮',
      description: 'Centralized Docker and Kubernetes management',
      port: '8443',
      protocol: 'https'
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
      </div>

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
          <li>Go to the <strong>Tests</strong> tab to run automated tests</li>
        </ul>
      </div>
    </div>
  );
}

export default Dashboard;
