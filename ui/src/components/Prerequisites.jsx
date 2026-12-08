import React, { useEffect, useState, useCallback } from 'react';
import axios from 'axios';

const ICONS = { ok: '✅', fail: '❌', warn: '⚠️', skip: '⏭️' };

function Prerequisites({ socket, onShowConsole, onGoToSetup }) {
  const [checks, setChecks] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [repairing, setRepairing] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data } = await axios.get('/api/prereqs', { timeout: 120000 });
      setChecks(data.checks);
    } catch (e) {
      setError(e.response?.data?.error || e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!socket) return;
    const onDone = ({ id }) => {
      if (id === 'repair') {
        setRepairing(false);
        load();
      }
    };
    socket.on('setup:done', onDone);
    return () => socket.off('setup:done', onDone);
  }, [socket, load]);

  const repair = async () => {
    try {
      await axios.post('/api/setup/repair');
      setRepairing(true);
      onShowConsole();
    } catch (e) {
      setError(e.response?.data?.error || e.message);
    }
  };

  const groups = {};
  (checks || []).forEach((c) => {
    (groups[c.group] = groups[c.group] || []).push(c);
  });
  const order = (name) => (name === 'Local tools' ? 0 : name === 'Configuration' ? 1 : 2);
  const groupNames = Object.keys(groups).sort((a, b) => order(a) - order(b) || a.localeCompare(b));

  const failed = (checks || []).filter((c) => c.status === 'fail').length;
  const total = (checks || []).length;
  const ready = checks && failed === 0;

  return (
    <div className="prereq">
      <div className={`prereq-summary ${loading ? 'loading' : ready ? 'ok' : 'fail'}`}>
        <div>
          <h2>
            {loading ? '⏳ Checking prerequisites...' : ready ? '🟢 Everything is ready' : `🔴 ${failed} problem${failed > 1 ? 's' : ''} to fix`}
          </h2>
          {checks && !loading && <p>{total - failed} of {total} checks passed</p>}
        </div>
        <div className="prereq-actions">
          <button className="btn btn-secondary" onClick={load} disabled={loading}>🔄 Re-check</button>
          {ready && (
            <button className="btn btn-start" onClick={onGoToSetup}>Continue to Setup →</button>
          )}
        </div>
      </div>

      {error && <div className="status-badge stopped">❌ {error}</div>}

      {groupNames.map((name) => (
        <section key={name} className="prereq-group">
          <h3>{name}</h3>
          <ul>
            {groups[name].map((c) => (
              <li key={c.id} className={`prereq-item ${c.status}`}>
                <span className="prereq-icon">{ICONS[c.status]}</span>
                <div className="prereq-body">
                  <strong>{c.label}</strong>
                  <span className="prereq-detail">{c.detail}</span>
                  {c.status === 'fail' && c.fix && c.fix !== 'repair' && (
                    <span className="prereq-fix">💡 {c.fix}</span>
                  )}
                </div>
                {c.status === 'fail' && c.fix === 'repair' && (
                  <button className="btn btn-start" onClick={repair} disabled={repairing}>
                    {repairing ? '⏳ Installing...' : '🔧 Repair automatically'}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

export default Prerequisites;
