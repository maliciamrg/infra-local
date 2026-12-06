import React, { useState, useEffect } from 'react';
import axios from 'axios';

function TestRunner({ socket }) {
  const [running, setRunning] = useState(false);
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Load previous test results
    loadResults();

    if (socket) {
      socket.on('test:start', () => setRunning(true));
      socket.on('test:complete', () => {
        setRunning(false);
        loadResults();
      });
      socket.on('test:error', (data) => {
        setRunning(false);
        console.error('Test error:', data);
      });
    }

    return () => {
      if (socket) {
        socket.off('test:start');
        socket.off('test:complete');
        socket.off('test:error');
      }
    };
  }, [socket]);

  const loadResults = async () => {
    try {
      const response = await axios.get('/api/test/results');
      setResults(response.data);
    } catch (error) {
      console.error('Failed to load test results:', error);
    } finally {
      setLoading(false);
    }
  };

  const runTests = async () => {
    setRunning(true);
    try {
      await axios.post('/api/test/run');
    } catch (error) {
      console.error('Failed to run tests:', error);
      setRunning(false);
    }
  };

  if (loading && !results) {
    return <div className="loading">Loading test results...</div>;
  }

  const passCount = results?.stats?.expected || 0;
  const failCount = results?.stats?.unexpected || 0;
  const totalTests = passCount + failCount;
  const successRate = totalTests > 0 ? Math.round((passCount / totalTests) * 100) : 0;

  return (
    <div className="test-runner">
      <div className="test-controls">
        <button
          className="btn btn-primary"
          onClick={runTests}
          disabled={running}
        >
          {running ? '⏳ Running Tests...' : '▶ Run All Tests'}
        </button>
        <a href="/reports/index.html" target="_blank" rel="noopener noreferrer" className="btn btn-secondary">
          📊 View Full Report
        </a>
      </div>

      {results && (
        <div className="test-summary">
          <div className="summary-card">
            <div className="stat">
              <div className="stat-label">Total Tests</div>
              <div className="stat-value">{totalTests}</div>
            </div>
          </div>
          <div className="summary-card pass">
            <div className="stat">
              <div className="stat-label">✅ Passed</div>
              <div className="stat-value">{passCount}</div>
            </div>
          </div>
          <div className="summary-card fail">
            <div className="stat">
              <div className="stat-label">❌ Failed</div>
              <div className="stat-value">{failCount}</div>
            </div>
          </div>
          <div className="summary-card">
            <div className="stat">
              <div className="stat-label">Success Rate</div>
              <div className="stat-value">{successRate}%</div>
            </div>
          </div>
        </div>
      )}

      {results?.suites && (
        <div className="test-suites">
          <h3>Test Suites</h3>
          {results.suites.map((suite, idx) => (
            <div key={idx} className={`test-suite ${suite.stats.expected > 0 ? 'pass' : 'fail'}`}>
              <div className="suite-header">
                <h4>{suite.title}</h4>
                <span className="suite-stats">
                  {suite.stats.expected} passed, {suite.stats.unexpected} failed
                </span>
              </div>

              {suite.specs && suite.specs.map((spec, specIdx) => (
                <div key={specIdx} className={`test-spec ${spec.ok ? 'pass' : 'fail'}`}>
                  <div className="spec-title">
                    {spec.ok ? '✅' : '❌'} {spec.title}
                  </div>
                  {spec.tests && spec.tests.map((test, testIdx) => (
                    <div key={testIdx} className={`test-item ${test.ok ? 'pass' : 'fail'}`}>
                      <span className="test-status">{test.ok ? '✓' : '✗'}</span>
                      <span className="test-name">{test.title}</span>
                      {test.duration && <span className="test-duration">{test.duration}ms</span>}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          ))}
        </div>
      )}

      <div className="test-info">
        <h3>📋 Test Coverage</h3>
        <ul>
          <li><strong>Installation Tests:</strong> Verify apps deploy correctly</li>
          <li><strong>Startup Tests:</strong> Confirm containers start and become healthy</li>
          <li><strong>Functionality Tests:</strong> Test core features of each app</li>
          <li><strong>Shutdown Tests:</strong> Verify graceful shutdown</li>
          <li><strong>Visual Tests:</strong> Screenshot captures for manual review</li>
        </ul>
      </div>
    </div>
  );
}

export default TestRunner;
