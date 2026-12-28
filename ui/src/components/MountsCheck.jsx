import React, { useState, useEffect } from 'react';
import axios from 'axios';

const REASONS = {
  runner: 'Ansible/SSH is unavailable on the manager. Check Prerequisites.',
  config: 'Invalid UBUNTU_HOST, UBUNTU_USER or UBUNTU_PORT in the manager environment.',
  ssh: 'Could not read the Ubuntu server over SSH. Check connectivity and SSH key login in Prerequisites.',
  none: 'No cifs/nfs entries were found in /etc/fstab. Run "1. Install Ubuntu server" in Setup to configure the TrueNAS mounts.',
  manager: 'Could not contact the manager. Check its connection and try again.'
};

function MountsCheck({ runSignal = 0, onFeedback }) {
  const [result, setResult] = useState(null);
  const [checking, setChecking] = useState(false);

  const check = async () => {
    setChecking(true);
    setResult(null);
    try {
      const { data } = await axios.get('/api/mounts/check');
      setResult(data);
      onFeedback?.({ type: data.ok ? 'success' : 'error', text: data.ok ? `✅ All ${data.mounts.length} Ubuntu network mounts are mounted.` : `❌ Ubuntu mounts check: ${REASONS[data.reason] || 'Some mounts are unavailable. Review the results and check TrueNAS connectivity.'}` });
    } catch {
      setResult({ ok: false, reason: 'manager' });
      onFeedback?.({ type: 'error', text: `❌ Ubuntu mounts check: ${REASONS.manager}` });
    } finally {
      setChecking(false);
    }
  };

  useEffect(() => {
    if (runSignal > 0) check();
  }, [runSignal]);

  return (
    <section aria-label="Ubuntu mounts test">
      <button className="btn btn-secondary" onClick={check} disabled={checking}>
        {checking ? '⏳ Checking mounts...' : '💾 Test Ubuntu network mounts'}
      </button>
      <p className="app-description">
        Reads the cifs/nfs entries of /etc/fstab on the Ubuntu server and checks that each is mounted. Listing a mount point may trigger its automount; nothing else is changed.
        This does not verify share contents or permissions.
      </p>
      {result?.mounts && (
        <>
          {result.ok
            ? <p role="status">✅ All {result.mounts.length} network mounts are mounted.</p>
            : <p className="server-stats-error" role="alert">❌ {result.missingCount} of {result.mounts.length} mounts are not mounted. Check TrueNAS reachability and SMB/NFS services, the credentials file, then run <code>mount -a</code> or the Ubuntu setup.</p>}
          <ul>
            {result.mounts.map((m) => (
              <li key={m.path}>{m.mounted ? '✅' : '❌'} <code>{m.path}</code> ← <code>{m.source}</code> ({m.fstype})</li>
            ))}
          </ul>
        </>
      )}
      {result && !result.mounts && (
        <p className="server-stats-error" role="alert">❌ {REASONS[result.reason] || REASONS.ssh}</p>
      )}
    </section>
  );
}

export default MountsCheck;
