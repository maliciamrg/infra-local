import React, { useState, useEffect, useRef } from 'react';
import io from 'socket.io-client';
import axios from 'axios';
import Prerequisites from './components/Prerequisites';
import Dashboard from './components/Dashboard';
import Setup from './components/Setup';
import TestRunner from './components/TestRunner';
import CommandConsole from './components/CommandConsole';

const TABS = [
  { id: 'start', step: '1', label: '🚦 Prerequisites' },
  { id: 'setup', step: '2', label: '🛠️ Setup & Tests' },
  { id: 'dashboard', step: '3', label: '📊 Dashboard' }
];

function App() {
  const [activeTab, setActiveTab] = useState('start');
  const [socket, setSocket] = useState(null);
  const [appStatus, setAppStatus] = useState({});
  const [loading, setLoading] = useState(true);
  const [selectedApps, setSelectedApps] = useState(null);
  const consoleRef = useRef(null);
  const showFeedback = (entry) => consoleRef.current?.append(entry);

  useEffect(() => {
    // Connect to WebSocket
    const newSocket = io();
    setSocket(newSocket);

    // Fetch initial status
    fetchStatus();

    // Listen for real-time updates
    newSocket.on('command:complete', (data) => {
      fetchStatus();
    });

    return () => newSocket.close();
  }, []);

  const fetchStatus = async () => {
    try {
      const response = await axios.get('/api/status');
      setAppStatus(response.data);
      setLoading(false);
    } catch (error) {
      console.error('Failed to fetch status:', error);
      setLoading(false);
    }
  };

  return (
    <div className="app">
      <header className="app-header">
        <h1>🏠 Home Lab Manager</h1>
        <p className="subtitle">One-Click Application Management & Testing</p>
      </header>

      <nav className="tabs">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            className={`tab ${activeTab === tab.id ? 'active' : ''}`}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.step && <span className="tab-step">{tab.step}</span>}
            {tab.label}
          </button>
        ))}
      </nav>

      <main className="app-main">
        {activeTab === 'start' && (
          <Prerequisites
            socket={socket}
            onShowConsole={() => setActiveTab('setup')}
            onGoToSetup={() => setActiveTab('setup')}
          />
        )}
        {activeTab === 'dashboard' && (
          <Dashboard appStatus={appStatus} onRefresh={fetchStatus} loading={loading} onGoToSetup={() => setActiveTab('setup')} />
        )}
        <div className="workspace" style={{ display: activeTab === 'setup' ? 'grid' : 'none' }}>
          {activeTab === 'setup' && (
            <div className="workspace-actions">
              <section aria-labelledby="setup-heading">
                <h2 id="setup-heading">Ordered setup and quality gates</h2>
                <p className="app-description">Run each quality gate before its setup action. Tests and setup are separate actions.</p>
                <Setup socket={socket} onFeedback={showFeedback} selectedApps={selectedApps} setSelectedApps={setSelectedApps} />
              </section>
              <section aria-labelledby="tests-heading">
                <h2 id="tests-heading">Test actions</h2>
                <p className="app-description">Run each check separately from setup.</p>
                <TestRunner socket={socket} onFeedback={showFeedback} />
              </section>
            </div>
          )}
          <section className="workspace-console" aria-labelledby="console-heading">
            <h2 id="console-heading">Console</h2>
            <CommandConsole ref={consoleRef} socket={socket} />
          </section>
        </div>
      </main>

      <footer className="app-footer">
        <p>Infra Local Manager v1.0 • Press Ctrl+C to stop the server</p>
      </footer>
    </div>
  );
}

export default App;
