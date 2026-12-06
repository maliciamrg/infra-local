import React, { useState, useEffect } from 'react';
import io from 'socket.io-client';
import axios from 'axios';
import Dashboard from './components/Dashboard';
import TestRunner from './components/TestRunner';
import CommandConsole from './components/CommandConsole';
import './App.css';

function App() {
  const [activeTab, setActiveTab] = useState('dashboard');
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
        <button
          className={`tab ${activeTab === 'dashboard' ? 'active' : ''}`}
          onClick={() => setActiveTab('dashboard')}
        >
          📊 Dashboard
        </button>
        <button
          className={`tab ${activeTab === 'tests' ? 'active' : ''}`}
          onClick={() => setActiveTab('tests')}
        >
          ✅ Tests
        </button>
        <button
          className={`tab ${activeTab === 'console' ? 'active' : ''}`}
          onClick={() => setActiveTab('console')}
        >
          💻 Console
        </button>
      </nav>

      <main className="app-main">
        {activeTab === 'dashboard' && (
          <Dashboard appStatus={appStatus} onRefresh={fetchStatus} loading={loading} />
        )}
        {activeTab === 'tests' && <TestRunner socket={socket} />}
        {activeTab === 'console' && <CommandConsole socket={socket} />}
      </main>

      <footer className="app-footer">
        <p>Infra Local Manager v1.0 • Press Ctrl+C to stop the server</p>
      </footer>
    </div>
  );
}

export default App;
