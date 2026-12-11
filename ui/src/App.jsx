import React, { useState, useEffect } from 'react';
import io from 'socket.io-client';
import axios from 'axios';
import Prerequisites from './components/Prerequisites';
import Dashboard from './components/Dashboard';
import Setup from './components/Setup';
import TestRunner from './components/TestRunner';
import CommandConsole from './components/CommandConsole';
import './App.css';

const TABS = [
  { id: 'start', step: '1', label: '🚦 Prerequisites' },
  { id: 'setup', step: '2', label: '🛠️ Setup' },
  { id: 'dashboard', step: '3', label: '📊 Dashboard' },
  { id: 'tests', label: '✅ Tests' },
  { id: 'console', label: '💻 Console' }
];

function App() {
  const [activeTab, setActiveTab] = useState('start');
  const [socket, setSocket] = useState(null);
  const [appStatus, setAppStatus] = useState({});
  const [loading, setLoading] = useState(true);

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
            onShowConsole={() => setActiveTab('console')}
            onGoToSetup={() => setActiveTab('setup')}
          />
        )}
        {activeTab === 'setup' && <Setup socket={socket} onShowConsole={() => setActiveTab('console')} />}
        {activeTab === 'dashboard' && (
          <Dashboard appStatus={appStatus} onRefresh={fetchStatus} loading={loading} onGoToSetup={() => setActiveTab('setup')} />
        )}
        {activeTab === 'tests' && <TestRunner socket={socket} />}
        {/* Keep the console mounted so streamed output is not lost when switching tabs */}
        <div style={{ display: activeTab === 'console' ? 'block' : 'none' }}>
          <CommandConsole socket={socket} />
        </div>
      </main>

      <footer className="app-footer">
        <p>Infra Local Manager v1.0 • Press Ctrl+C to stop the server</p>
      </footer>
    </div>
  );
}

export default App;
