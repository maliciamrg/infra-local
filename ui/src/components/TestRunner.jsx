import React, { useState, useEffect } from 'react';
import axios from 'axios';
import ContinueCheck from './ContinueCheck';
import MountsCheck from './MountsCheck';
import NfsMaprootCheck from './NfsMaprootCheck';
import TrueNasDavidChecks from './TrueNasDavidChecks';
import OptionalApps from './OptionalApps';

function TestRunner({ socket, onFeedback }) {
  const [running, setRunning] = useState(false);
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(true);
  const [statusLoaded, setStatusLoaded] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    let eventReceived = false;
    loadResults();

    const syncStatus = async () => {
      try {
        const response = await axios.get('/api/test/status');
        if (active && !eventReceived) {
          setRunning(response.data.running);
          setError(response.data.lastError || '');
        }
        if (active) setStatusLoaded(true);
      } catch {
        if (active) {
          setStatusLoaded(false);
          setError('Could not check the test runner. Check the manager connection and reopen Setup & Tests.');
        }
      }
    };
    if (socket) {
      const onStart = () => { eventReceived = true; setRunning(true); setError(''); };
      const onComplete = () => {
        eventReceived = true;
        setRunning(false);
        loadResults();
      };
      const onError = (data) => {
        eventReceived = true;
        setRunning(false);
        setResults(null);
        setError(data?.error || 'Test run failed. Check the manager logs and try again.');
      };
      const onConnect = () => { eventReceived = false; syncStatus(); };
      socket.on('test:start', onStart);
      socket.on('test:complete', onComplete);
      socket.on('test:error', onError);
      socket.on('connect', onConnect);
      syncStatus();
      return () => {
        active = false;
        socket.off('test:start', onStart);
        socket.off('test:complete', onComplete);
        socket.off('test:error', onError);
        socket.off('connect', onConnect);
      };
    }
    syncStatus();
    return () => { active = false; };
  }, [socket]);

  const loadResults = async () => {
    try {
      const response = await axios.get('/api/test/results');
      setResults(response.data);
    } catch (error) {
      if (error.response?.status === 404) {
        setResults(null);
      } else {
        setError(error.response?.data?.error || 'Could not load test results. Check the manager connection and try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  const runTests = async () => {
    setError('');
    setRunning(true);
    try {
      const response = await axios.post('/api/test/run');
      setResults(response.data);
      setRunning(false);
      const passed = response.data.stats?.expected || 0;
      const failed = response.data.stats?.unexpected || 0;
      onFeedback({ type: failed ? 'error' : 'success', text: `Playwright results: ${passed} passed, ${failed} failed. Open the full report for details.` });
    } catch (error) {
      setError(error.response?.data?.error || 'Could not start the tests. Check the manager connection and try again.');
      if (error.response?.status === 409) {
        setRunning(true);
        try {
          const response = await axios.get('/api/test/status');
          setRunning(response.data.running);
          if (!response.data.running) await loadResults();
        } catch {
          setStatusLoaded(false);
          setError('Could not check the test runner. Check the manager connection and reopen Setup & Tests.');
        }
      } else {
        setRunning(false);
      }
      onFeedback({ type: 'error', text: `❌ ${error.response?.data?.error || 'Could not start the tests. Check the manager connection and try again.'}` });
    }
  };

  const passCount = results?.stats?.expected || 0;
  const failCount = results?.stats?.unexpected || 0;
  const totalTests = passCount + failCount;
  const successRate = totalTests > 0 ? Math.round((passCount / totalTests) * 100) : 0;

  // Playwright JSON nests describe blocks inside file suites; flatten to groups with specs
  const collectSuites = (list = []) =>
    list.flatMap((s) => [
      ...(s.specs?.length ? [{ title: s.title, specs: s.specs }] : []),
      ...collectSuites(s.suites)
    ]);
  const suites = collectSuites(results?.suites);

  return (
    <div className="test-runner">
      <div className="test-controls">
        <button
          className="btn btn-primary"
          onClick={runTests}
          disabled={running || !statusLoaded}
          title={!statusLoaded ? 'Checking the test runner status' : running ? 'Tests are already running' : undefined}
        >
          {running ? '⏳ Running Tests...' : '▶ Run All Test Suites'}
        </button>
        <a href="/reports/index.html" target="_blank" rel="noopener noreferrer" className="btn btn-secondary">
          📊 View Full Report
        </a>
      </div>
      <details className="individual-checks">
        <summary>Individual read-only checks</summary>
      <OptionalApps />
      <div className="dashboard-info">
        <h3>TrueNAS user and dataset ACLs</h3>
        <TrueNasDavidChecks onFeedback={onFeedback} />
      </div>
      <div className="dashboard-info">
        <h3>TrueNAS NFS Maproot</h3>
        <NfsMaprootCheck onFeedback={onFeedback} />
      </div>
      <div className="dashboard-info">
        <h3>Ubuntu network mounts</h3>
        <MountsCheck onFeedback={onFeedback} />
      </div>
      <div className="dashboard-info">
        <h3>Continue and Ollama</h3>
        <ContinueCheck onFeedback={onFeedback} />
      </div>
      </details>

      {loading && !results && <p className="app-description">Loading test results...</p>}
      {error && <p className="server-stats-error" role="alert">❌ {error}</p>}
      {running && <p role="status">⏳ Tests are running. You can leave this tab and return later.</p>}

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

      {suites.length > 0 && (
        <div className="test-suites">
          <h3>Test Suites</h3>
          {suites.map((suite, idx) => {
            const passed = suite.specs.filter((s) => s.ok).length;
            const failed = suite.specs.length - passed;
            return (
              <div key={idx} className={`test-suite ${failed === 0 ? 'pass' : 'fail'}`}>
                <div className="suite-header">
                  <h4>{suite.title}</h4>
                  <span className="suite-stats">{passed} passed, {failed} failed</span>
                </div>

                {suite.specs.map((spec, specIdx) => (
                  <div key={specIdx} className={`test-spec ${spec.ok ? 'pass' : 'fail'}`}>
                    <div className="spec-title">
                      {spec.ok ? '✅' : '❌'} {spec.title}
                    </div>
                  </div>
                ))}
              </div>
            );
          })}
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
