import React, { useState } from 'react';
import axios from 'axios';

function OllamaModels() {
  const [models, setModels] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [localCheck, setLocalCheck] = useState(null);
  const [checkingLocal, setCheckingLocal] = useState(false);

  const checkLocal = async () => {
    setCheckingLocal(true);
    setLocalCheck(null);
    try {
      const { data } = await axios.get('/api/ollama/local-check');
      setLocalCheck(data);
    } catch {
      setLocalCheck({ ok: false, reason: 'manager' });
    } finally {
      setCheckingLocal(false);
    }
  };

  const refresh = async () => {
    setLoading(true);
    setModels(null);
    setError('');
    try {
      const { data } = await axios.get('/api/ollama/models');
      setModels(data.models);
    } catch (err) {
      setError(err.response?.data?.error || 'Could not load Ollama models. Check the manager connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="ollama-models" aria-label="Ollama models">
      <p className="app-description">
        Installation defaults: llama3.1:8b, qwen2.5-coder:7b and qwen3:8b.
        Run the Ollama setup to download missing default models.
      </p>
      <button className="btn btn-secondary" onClick={refresh} disabled={loading}>
        {loading ? '⏳ Loading models...' : '📋 List installed models'}
      </button>
      {error && <p className="server-stats-error" role="alert">❌ {error}</p>}
      {models && (
        <div aria-live="polite">
          <strong>Installed models</strong>
          {models.length ? (
            <ul>{models.map((name, index) => <li key={`${name}-${index}`}><code>{name}</code></li>)}</ul>
          ) : <p>No models installed. Run the Ollama setup to download the defaults.</p>}
        </div>
      )}
      <div>
        <button className="btn btn-secondary" onClick={checkLocal} disabled={checkingLocal}>
          {checkingLocal ? '⏳ Checking local connection...' : '🔌 Check Ollama connection'}
        </button>
        <p className="app-description">Checks the Ubuntu server's Ollama API directly from the manager computer, not necessarily from the computer running your editor.</p>
        {localCheck?.ok && (
          <p role="status">✅ The Ubuntu Ollama API responded ({localCheck.modelCount} installed models). This does not verify Continue's configuration or connectivity from another computer.</p>
        )}
        {localCheck && !localCheck.ok && (
          <div className="server-stats-error" role="alert">
            {localCheck.reason === 'manager' ? (
              <p>❌ Could not contact the manager. Check its connection and try again.</p>
            ) : (
              <>
                <p>❌ {localCheck.reason === 'refused' ? 'The Ubuntu server refused the connection on port 11434.' : localCheck.reason === 'response' ? 'The Ubuntu endpoint did not return a valid Ollama response.' : 'The Ubuntu Ollama API could not be reached.'}</p>
                <p>Check UBUNTU_HOST, that Ollama is running and listening on the trusted LAN, and the firewall. If your editor runs on another device, test the connection there too. See <code>ansible/README.md</code>.</p>
              </>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

export default OllamaModels;
