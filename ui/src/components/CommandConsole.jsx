import React, { useEffect, useState } from 'react';

function CommandConsole({ socket }) {
  const [logs, setLogs] = useState([]);
  const [autoScroll, setAutoScroll] = useState(true);

  useEffect(() => {
    if (!socket) return;

    socket.on('command:output', (data) => {
      setLogs((prev) => [...prev, { type: data.type, text: data.data }]);
    });

    socket.on('command:start', (data) => {
      setLogs((prev) => [
        ...prev,
        { type: 'info', text: `\n📌 ${data.action || 'Starting'} ${data.app}...\n` }
      ]);
    });

    socket.on('command:complete', (data) => {
      setLogs((prev) => [
        ...prev,
        { type: 'success', text: `✅ ${data.action || 'Command'} completed successfully\n` }
      ]);
    });

    socket.on('command:error', (data) => {
      setLogs((prev) => [...prev, { type: 'error', text: `❌ Error: ${data.error}\n` }]);
    });

    return () => {
      socket.off('command:output');
      socket.off('command:start');
      socket.off('command:complete');
      socket.off('command:error');
    };
  }, [socket]);

  const clearLogs = () => setLogs([]);

  return (
    <div className="console">
      <div className="console-toolbar">
        <label className="checkbox-label">
          <input
            type="checkbox"
            checked={autoScroll}
            onChange={(e) => setAutoScroll(e.target.checked)}
          />
          Auto-scroll
        </label>
        <button className="btn btn-secondary" onClick={clearLogs}>
          🗑 Clear Logs
        </button>
      </div>

      <div className="console-output">
        {logs.length === 0 ? (
          <div className="console-empty">📭 No logs yet. Execute a command to see output here.</div>
        ) : (
          logs.map((log, idx) => (
            <div key={idx} className={`log-line log-${log.type}`}>
              {log.text}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export default CommandConsole;
