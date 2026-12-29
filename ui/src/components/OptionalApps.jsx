import React, { useEffect, useState } from 'react';
import axios from 'axios';

export default function OptionalApps({ host, onGoToSetup }) {
  const [apps, setApps] = useState([]);
  const [name, setName] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    axios.get('/api/optional-apps').then(({ data }) => {
      setApps(data.apps);
      setName(data.apps[0]?.name || '');
    }).catch(() => setError('Could not load optional applications. Check the manager connection.'));
  }, []);

  const check = async () => {
    setBusy(true);
    setResult(null);
    setError('');
    try {
      const { data } = await axios.get(`/api/optional-apps/${name}/check`);
      setResult(data);
    } catch (err) {
      setError(err.response?.data?.error || 'Check failed. Verify the manager connection and retry.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="dashboard-info">
      <h3>Optional Ubuntu applications</h3>
      <p>Check prepared Ubuntu projects here. To deploy them, select the applications in step 2 of Setup &amp; Tests. Prepare each project using <code>docker/README.md</code>, choose a free host port and review its security requirements. Frigate has its own dashboard card.</p>
      <label>
        Application{' '}
        <select value={name} disabled={busy} onChange={(event) => { setName(event.target.value); setResult(null); setError(''); }}>
          {apps.map((app) => <option key={app.name} value={app.name}>{app.label}</option>)}
        </select>
      </label>{' '}
      <button className="btn btn-secondary" disabled={!name || busy} onClick={check}>
        {busy ? 'Checking...' : 'Check configuration and status'}
      </button>
      {onGoToSetup && <button className="btn btn-secondary" onClick={onGoToSetup}>Open setup instructions</button>}
      {name === 'mqtt-explorer' && <p>Warning: this community image has not been updated in years. Restrict access to a trusted LAN.</p>}
      {name === 'paperless' && <p>Paperless-ngx and Paperless AI are separate projects. Review any existing Paperless installation before staging a new one; existing data is not migrated.</p>}
      {error && <p role="alert">❌ {error}</p>}
      {result && (
        <div role="status">
          <p>{result.configValid ? '✅ Compose configuration parses' : '❌ Could not verify Compose configuration. Check SSH, Docker, the project and its .env on Ubuntu; see docker/README.md.'}</p>
          <p>Container: {result.state}. This does not verify application health, dependencies, security or port availability.</p>
          {host && result.state === 'running' && result.port && (
            <a href={`${result.protocol}://${host}:${result.port}`} target="_blank" rel="noopener noreferrer">Open {host}:{result.port}</a>
          )}
        </div>
      )}
    </section>
  );
}
