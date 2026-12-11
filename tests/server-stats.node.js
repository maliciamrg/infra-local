import { test } from 'node:test';
import assert from 'node:assert/strict';
import { collectServerStats, parseStats, sshArgsForHost, STATS_SCRIPT } from '../api/server-stats.js';

test('parses CPU, RAM, filesystem and NVIDIA metrics', () => {
  const stats = parseStats('os\tUbuntu 24.04 LTS\nkernel\tLinux 6.8.0\ncpu\t24.5\nmemory\t4096\t8192\ndisk\t512\t1024\nnvidia\tGPU 0, 40, 100, 200, 55\n');
  assert.deepEqual(stats, {
    os: 'Ubuntu 24.04 LTS', kernel: 'Linux 6.8.0',
    cpuPercent: 24.5, memory: { used: 4096, total: 8192 }, disk: { used: 512, total: 1024 },
    gpus: [{ name: 'GPU 0', utilizationPercent: 40, memoryUsedMiB: 100, memoryTotalMiB: 200, temperatureC: 55 }]
  });
});

test('reports unavailable values and identifies non-NVIDIA GPUs', () => {
  const stats = parseStats('cpu\t\nmemory\tbad\t0\nnvidia\tNVIDIA, [N/A], [N/A], [N/A], [N/A]\n');
  assert.equal(stats.cpuPercent, null);
  assert.equal(stats.os, null);
  assert.equal(stats.kernel, null);
  assert.equal(stats.memory, null);
  assert.equal(stats.gpus[0].utilizationPercent, null);
  assert.deepEqual(parseStats('gpu\t00:02.0 VGA compatible controller: Example\n').gpus,
    [{ name: '00:02.0 VGA compatible controller: Example' }]);
});

test('uses inventory SSH settings as arguments and rejects invalid destinations', () => {
  const args = sshArgsForHost('alias', {
    ansible_host: 'server.local', ansible_user: 'lab', ansible_port: 2222,
    ansible_ssh_private_key_file: '~/.ssh/lab key'
  });
  assert.deepEqual(args.slice(-5), ['-i', '~/.ssh/lab key', 'lab@server.local', 'sh', '-s']);
  assert.throws(() => sshArgsForHost('bad', { ansible_host: '-oProxyCommand=bad' }));
  assert.throws(() => sshArgsForHost('bad', { ansible_port: 99999 }));
});

test('returns independent results for successful, unreachable and invalid hosts', async () => {
  const hosts = { good: {}, offline: {}, bad: { ansible_host: '-invalid' } };
  const servers = await collectServerStats(hosts, async (args, script) => {
    assert.equal(script, STATS_SCRIPT);
    return args.includes('good')
      ? { ok: true, stdout: 'cpu\t10\n' }
      : { ok: false };
  });
  assert.equal(servers[0].stats.cpuPercent, 10);
  assert.match(servers[1].error, /SSH connection/);
  assert.match(servers[2].error, /inventory/);
});
