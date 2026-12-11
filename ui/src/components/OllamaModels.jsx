import React, { useState } from 'react';
import axios from 'axios';

function OllamaModels() {
  const [models, setModels] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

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
    </section>
  );
}

export default OllamaModels;
