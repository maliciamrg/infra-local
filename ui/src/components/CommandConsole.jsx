import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';

const CommandConsole = forwardRef(function CommandConsole({ socket }, ref) {
  const [logs, setLogs] = useState([]);
  const [autoScroll, setAutoScroll] = useState(true);
  const outputRef = useRef(null);

  useImperativeHandle(ref, () => ({
    append: (entry) => setLogs((prev) => [...prev, entry])
  }), []);

  useEffect(() => {
    if (autoScroll && outputRef.current) {
      outputRef.current.scrollTop = outputRef.current.scrollHeight;
    }
  }, [logs, autoScroll]);

  useEffect(() => {
    if (!socket) return;

    const onOutput = (data) => {
      setLogs((prev) => [...prev, { type: data.type, text: data.data }]);
    };

    const onStart = (data) => {
      setLogs((prev) => [
        ...prev,
        { type: 'info', text: `\n📌 ${data.action || 'Starting'} ${data.app}...\n` }
      ]);
    };

    const onComplete = (data) => {
      setLogs((prev) => [
        ...prev,
        { type: 'success', text: `✅ ${data.action || 'Command'} completed successfully\n` }
      ]);
    };

    const onError = (data) => {
      setLogs((prev) => [...prev, { type: 'error', text: `❌ Error: ${data.error}\n` }]);
    };
    const onTestStart = () => setLogs((prev) => [...prev, { type: 'info', text: '▶ Playwright test suite started.\n' }]);
    const onTestComplete = () => setLogs((prev) => [...prev, { type: 'info', text: 'Playwright test suite finished. See test results or the full report.\n' }]);
    const onTestError = (data) => setLogs((prev) => [...prev, { type: 'error', text: `❌ ${data.error}\n` }]);

    socket.on('command:output', onOutput);
    socket.on('command:start', onStart);
    socket.on('command:complete', onComplete);
    socket.on('command:error', onError);
    socket.on('test:start', onTestStart);
    socket.on('test:complete', onTestComplete);
    socket.on('test:error', onTestError);

    return () => {
      socket.off('command:output', onOutput);
      socket.off('command:start', onStart);
      socket.off('command:complete', onComplete);
      socket.off('command:error', onError);
      socket.off('test:start', onTestStart);
      socket.off('test:complete', onTestComplete);
      socket.off('test:error', onTestError);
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

      <div className="console-output" ref={outputRef} role="log" aria-label="Execution output">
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
});

export default CommandConsole;
