import React, { useState, useEffect } from 'react';
import axios from 'axios';

function ContinueCheck({ runSignal = 0 }) {
  const [result, setResult] = useState(null);
  const [checking, setChecking] = useState(false);

  const check = async () => {
    setChecking(true);
    setResult(null);
    try {
      const { data } = await axios.get('/api/ollama/continue-check');
      setResult(data);
    } catch {
      setResult({ ok: false, reason: 'manager' });
    } finally {
      setChecking(false);
    }
  };

  useEffect(() => {
    if (runSignal > 0) check();
  }, [runSignal]);

  return (
    <section aria-label="Continue connection test">
      <button className="btn btn-secondary" onClick={check} disabled={checking}>
        {checking ? '⏳ Checking Continue connection...' : '🔌 Test Continue connection'}
      </button>
      <p className="app-description">
        Checks the Ollama API and default qwen3:8b model from the manager computer, not necessarily the Windows PC running Continue.
        This does not inspect Continue, verify model generation or test Agent mode.
      </p>
      {result?.ok && result.modelPresent && (
        <p role="status">✅ Ollama responded and qwen3:8b is installed. Reload Continue and test Agent mode on the Windows PC.</p>
      )}
      {result?.ok && !result.modelPresent && (
        <p role="alert">⚠️ Ollama responded, but qwen3:8b is not installed. Run Ollama setup to pull the default model or configure Continue with an installed model.</p>
      )}
      {result && !result.ok && (
        <p className="server-stats-error" role="alert">
          ❌ {result.reason === 'manager'
            ? 'Could not contact the manager. Check its connection and try again.'
            : 'Could not reach a valid Ollama API from the manager. Check UBUNTU_HOST, Ollama and the trusted LAN firewall, then retry.'}
        </p>
      )}
    </section>
  );
}

export default ContinueCheck;
