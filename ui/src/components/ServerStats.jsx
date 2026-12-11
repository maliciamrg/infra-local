import React, { useState } from 'react';
import axios from 'axios';

const formatBytes = (bytes) => `${(bytes / (1024 ** 3)).toFixed(1)} GiB`;
const formatUsage = (value) => value
  ? `${formatBytes(value.used)} / ${formatBytes(value.total)} (${(value.used / value.total * 100).toFixed(1)}%)`
  : 'Unavailable';

function ServerStats() {
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const refresh = async () => {
    setLoading(true);
    setError('');
    setResult(null);
    try {
      const response = await axios.get('/api/server-stats');
      setResult(response.data);
    } catch (err) {
      setError(err.response?.data?.error || 'Could not retrieve server statistics. Check the manager connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="server-stats" aria-labelledby="server-stats-title">
      <div className="server-stats-heading">
        <div>
          <h2 id="server-stats-title">Server statistics</h2>
          <p>Read-only snapshot of servers in the Ansible inventory.</p>
        </div>
        <button className="btn btn-secondary" onClick={refresh} disabled={loading}>
          {loading ? '⏳ Collecting statistics...' : '📊 Get server statistics'}
        </button>
      </div>
      {error && <p className="server-stats-error" role="alert">❌ {error}</p>}
      {result && (
        <>
          <p className="server-stats-time">Collected: {new Date(result.collectedAt).toLocaleString()}</p>
          {result.servers.length === 0 && <p>No servers found. Add hosts to the Ansible inventory and try again.</p>}
          <div className="server-stats-grid">
            {result.servers.map((server) => (
              <article className="server-stats-card" key={server.name}>
                <h3>{server.name}</h3>
                {server.error ? <p className="server-stats-error">❌ {server.error}</p> : (
                  <dl>
                    <dt>Operating system</dt><dd>{server.stats.os || 'Unavailable'}</dd>
                    <dt>Kernel</dt><dd>{server.stats.kernel || 'Unavailable'}</dd>
                    <dt>CPU usage (1 second)</dt>
                    <dd>{server.stats.cpuPercent === null ? 'Unavailable' : `${server.stats.cpuPercent.toFixed(1)}%`}</dd>
                    <dt>RAM used</dt><dd>{formatUsage(server.stats.memory)}</dd>
                    <dt>Root filesystem used</dt><dd>{formatUsage(server.stats.disk)}</dd>
                    <dt>Graphics</dt>
                    <dd>
                      {server.stats.gpus.length ? server.stats.gpus.map((gpu, index) => (
                        <div key={`${gpu.name}-${index}`}>
                          {gpu.name}
                          {gpu.utilizationPercent != null && ` · ${gpu.utilizationPercent}% usage`}
                          {gpu.memoryUsedMiB != null && gpu.memoryTotalMiB != null && ` · ${gpu.memoryUsedMiB} / ${gpu.memoryTotalMiB} MiB`}
                          {gpu.temperatureC != null && ` · ${gpu.temperatureC} °C`}
                        </div>
                      )) : 'Unavailable (no supported GPU tool or GPU detected)'}
                    </dd>
                  </dl>
                )}
              </article>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

export default ServerStats;
