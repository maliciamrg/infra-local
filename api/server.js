import express from 'express';
import cors from 'cors';
import { Server } from 'socket.io';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import net from 'net';
import dotenv from 'dotenv';
import { exec, execFile, spawn } from 'child_process';
import { promisify } from 'util';
import fs from 'fs/promises';
import { collectServerStats } from './server-stats.js';
import { checkMounts } from './mounts-check.js';
import { parseOllamaModels } from './ollama-models.js';
import { checkLocalOllama } from './ollama-local-check.js';
import { createTestRunner } from './test-runner.js';
import { checkNfsMaproot, parseMaintenanceConfig } from './nfs-maproot-check.js';
import { checkDavidUser, checkDavidAcls } from './truenas-acl-check.js';
import { evaluateGates, GATES_BY_STEP } from './setup-gates.js';
import { STANDALONE_APPS, standaloneActionCommand } from './standalone-apps.js';
import { OPTIONAL_APPS, DEPLOYABLE_APPS, optionalApp, parsePublishedPort, validDeploymentSelection } from './optional-apps.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const execAsync = promisify(exec);

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

const PORT = process.env.MANAGER_PORT || 3000;
const REPO_ROOT = path.resolve(__dirname, '..');

// Ubuntu host configuration from .env
const UBUNTU_HOST = process.env.UBUNTU_HOST || '192.168.1.35';
const UBUNTU_USER = process.env.UBUNTU_USER || 'root';
const UBUNTU_SSH_KEY = process.env.UBUNTU_SSH_KEY || '~/.ssh/id_ed25519_lab';
const UBUNTU_PORT = process.env.UBUNTU_PORT || 22;

// Docker directories on Ubuntu
const FRIGATE_DIR = process.env.FRIGATE_DIR || '/srv/frigate';
const PAPERLESS_DIR = process.env.PAPERLESS_DIR || '/srv/paperless';

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../ui/dist')));

// Execute SSH command on Ubuntu host. Pass quiet=true to keep output off the
// shared Socket.IO console (used for credentials).
const executeSSHCommand = async (command, quiet = false, timeoutMs = 300000) => {
  return new Promise((resolve, reject) => {
    const sshCmd = `ssh -o BatchMode=yes -o ConnectTimeout=8 -i ${UBUNTU_SSH_KEY} -p ${UBUNTU_PORT} ${UBUNTU_USER}@${UBUNTU_HOST} "${command.replace(/"/g, '\\"')}"`;
    
    const childProcess = exec(sshCmd, { maxBuffer: 10 * 1024 * 1024, timeout: timeoutMs });
    let stdout = '';
    let stderr = '';

    childProcess.stdout?.on('data', (data) => {
      stdout += data;
      if (!quiet) io.emit('command:output', { type: 'stdout', data: data.toString() });
    });

    childProcess.stderr?.on('data', (data) => {
      stderr += data;
      if (!quiet) io.emit('command:output', { type: 'stderr', data: data.toString() });
    });

    childProcess.on('close', (code) => {
      if (code === 0) {
        resolve({ stdout, stderr, code });
      } else {
        reject(new Error(`SSH command failed: ${stderr || stdout}`));
      }
    });
  });
};

// Check if an app is running on Ubuntu (exact container name, or systemd unit)
const checkContainerStatus = async (name) => {
  try {
    if (STANDALONE_APPS[name]?.kind === 'systemd') {
      const { stdout } = await executeSSHCommand(`systemctl is-active ${name}`, true, 15000);
      return stdout.trim() === 'active';
    }
    const command = `docker ps --filter "name=^/${name}$" --format "{{.State}}"`;
    const { stdout } = await executeSSHCommand(command, true, 15000);
    return stdout.trim() === 'running';
  } catch (error) {
    if (!/inactive|failed|unknown/.test(error.message)) {
      console.error(`Error checking ${name}:`, error.message);
    }
    return false;
  }
};

// API Routes

// Health check
app.get('/api/health', (req, res) => {
  res.json({ 
    status: 'ok', 
    ubuntu_host: UBUNTU_HOST,
    ubuntu_port: UBUNTU_PORT,
    manager_port: PORT
  });
});

// Host used by the UI to build links reachable from other LAN devices
app.get('/api/config', (req, res) => {
  res.json({ ubuntu_host: UBUNTU_HOST });
});

app.get('/api/optional-apps', (req, res) => {
  res.json({ apps: Object.entries(OPTIONAL_APPS).map(([name, info]) => ({ name, ...info })) });
});

app.get('/api/optional-apps/:name/check', async (req, res) => {
  const { name } = req.params;
  const info = optionalApp(name);
  if (!info) return res.status(404).json({ error: 'Unknown optional application.' });
  res.set('Cache-Control', 'no-store');
  try {
    const { stdout } = await executeSSHCommand(
      `docker ps -a --filter "name=^/${name}$" --filter "label=com.docker.compose.project=infra-${name}" --format "{{.State}}"`,
      true, 20000
    );
    let state = stdout.trim();
    if (!state) {
      const existing = await executeSSHCommand(
        `docker ps -a --filter "name=^/${name}$" --format "{{.State}}"`,
        true, 20000
      );
      state = existing.stdout.trim() ? 'name in use by another project; review before deploying' : 'not deployed';
    }
    let configValid = false;
    try {
      await executeSSHCommand(`cd /srv/${name} && docker compose -p infra-${name} config --quiet`, true, 20000);
      configValid = true;
    } catch {
      // The response intentionally excludes Compose output, which can contain secrets.
    }
    let port = null;
    if (state === 'running') {
      const result = await executeSSHCommand(`docker port ${name} ${info.internalPort}/tcp`, true, 20000);
      port = parsePublishedPort(result.stdout);
    }
    res.json({ state, configValid, port, protocol: info.protocol || 'http' });
  } catch (error) {
    console.error(`Optional application check failed for ${name}`);
    res.status(503).json({ error: 'Could not check Ubuntu or Docker. Verify SSH access and the Docker service, then retry.' });
  }
});

app.get('/api/ollama/models', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  try {
    const { stdout } = await executeSSHCommand('curl --fail --silent --show-error --max-time 8 http://127.0.0.1:11434/api/tags', true, 20000);
    res.json({ models: parseOllamaModels(stdout) });
  } catch (error) {
    console.error('Could not read Ollama models:', error.message);
    res.status(503).json({ error: 'Could not load Ollama models. Check that Ollama is running and SSH access to the Ubuntu server works, then try again.' });
  }
});

app.get('/api/ollama/local-check', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json(await checkLocalOllama({ host: UBUNTU_HOST }));
});

app.get('/api/ollama/continue-check', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json(await checkLocalOllama({ host: UBUNTU_HOST, targetModel: 'qwen3:8b' }));
});

// First-login credentials, read on demand from the server (never stored in the repo).
// Frigate: generated password in container logs. Paperless: admin entry in /srv/paperless/.env.
// Changed passwords are not tracked.
app.get('/api/app/:name/credentials', async (req, res) => {
  const { name } = req.params;
  const sources = {
    frigate: {
      command: `docker logs frigate 2>&1 | grep -E 'User: |Password: ' | tail -n 2`,
      parse: (out) => ({
        username: out.match(/User:\s*(\S+)/)?.[1],
        password: out.match(/Password:\s*(\S+)/)?.[1]
      })
    },
    paperless: {
      command: `grep -E '^PAPERLESS_ADMIN_(USER|PASSWORD)=' ${PAPERLESS_DIR}/.env`,
      parse: (out) => ({
        username: out.match(/PAPERLESS_ADMIN_USER=(.*)/)?.[1]?.trim(),
        password: out.match(/PAPERLESS_ADMIN_PASSWORD=(.*)/)?.[1]?.trim()
      })
    }
  };
  const source = sources[name];
  if (!source) return res.status(404).json({ error: `No credentials available for ${name}` });
  try {
    const { stdout } = await executeSSHCommand(source.command, true);
    const creds = source.parse(stdout);
    if (!creds.password) {
      return res.json({ found: false, note: 'Not found in container logs (already rotated or password changed).' });
    }
    res.set('Cache-Control', 'no-store');
    res.json({ found: true, ...creds });
  } catch (error) {
    res.status(500).json({ error: 'Could not read credentials from the server' });
  }
});

// Start/stop/restart/logs for standalone apps (no compose project)
app.all('/api/app/:name/:action', async (req, res, next) => {
  const { name, action } = req.params;
  const command = standaloneActionCommand(name, action);
  if (!command) return next();
  try {
    io.emit('command:start', { app: name, action });
    const { stdout } = await executeSSHCommand(command);
    if (action === 'logs') return res.json({ logs: stdout });
    await new Promise(r => setTimeout(r, 1500));
    const running = await checkContainerStatus(name);
    const success = action === 'stop' ? !running : running;
    io.emit('command:complete', { app: name, action, success });
    res.json({ success: true, running });
  } catch (error) {
    io.emit('command:error', { app: name, error: error.message });
    res.status(500).json({ error: error.message });
  }
});

// Get application status
app.get('/api/status', async (req, res) => {
  try {
    const names = ['frigate', 'ollama', 'paperless', 'portainer'];
    const results = await Promise.all(names.map((n) => checkContainerStatus(n)));
    const status = Object.fromEntries(names.map((n, i) => [n, results[i]]));
    res.json(status);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Start application on Ubuntu
app.post('/api/app/:name/start', async (req, res) => {
  const { name } = req.params;
  try {
    io.emit('command:start', { app: name });
    
    const appDirs = {
      'frigate': FRIGATE_DIR,
      'paperless': PAPERLESS_DIR
    };
    
    const appDir = appDirs[name];
    if (!appDir) return res.status(404).json({ error: `Application ${name} not found` });
    
    const command = `cd ${appDir} && docker compose up -d`;
    await executeSSHCommand(command);
    
    await new Promise(r => setTimeout(r, 2000));
    const running = await checkContainerStatus(name);
    
    io.emit('command:complete', { app: name, success: running });
    res.json({ success: true, running });
  } catch (error) {
    io.emit('command:error', { app: name, error: error.message });
    res.status(500).json({ error: error.message });
  }
});

// Stop application on Ubuntu
app.post('/api/app/:name/stop', async (req, res) => {
  const { name } = req.params;
  try {
    io.emit('command:start', { app: name, action: 'stop' });
    
    const appDirs = {
      'frigate': FRIGATE_DIR,
      'paperless': PAPERLESS_DIR
    };
    
    const appDir = appDirs[name];
    if (!appDir) return res.status(404).json({ error: `Application ${name} not found` });
    
    const command = `cd ${appDir} && docker compose down`;
    await executeSSHCommand(command);
    
    await new Promise(r => setTimeout(r, 1000));
    const running = await checkContainerStatus(name);
    
    io.emit('command:complete', { app: name, action: 'stop', success: !running });
    res.json({ success: true, running: false });
  } catch (error) {
    io.emit('command:error', { app: name, error: error.message });
    res.status(500).json({ error: error.message });
  }
});

// Restart application on Ubuntu
app.post('/api/app/:name/restart', async (req, res) => {
  const { name } = req.params;
  try {
    io.emit('command:start', { app: name, action: 'restart' });
    
    const appDirs = {
      'frigate': FRIGATE_DIR,
      'paperless': PAPERLESS_DIR
    };
    
    const appDir = appDirs[name];
    if (!appDir) return res.status(404).json({ error: `Application ${name} not found` });
    
    const command = `cd ${appDir} && docker compose restart`;
    await executeSSHCommand(command);
    
    await new Promise(r => setTimeout(r, 2000));
    const running = await checkContainerStatus(name);
    
    io.emit('command:complete', { app: name, action: 'restart', success: running });
    res.json({ success: true, running });
  } catch (error) {
    io.emit('command:error', { app: name, error: error.message });
    res.status(500).json({ error: error.message });
  }
});

// View logs from Ubuntu
app.get('/api/app/:name/logs', async (req, res) => {
  const { name } = req.params;
  try {
    const appDirs = {
      'frigate': FRIGATE_DIR,
      'paperless': PAPERLESS_DIR
    };
    
    const appDir = appDirs[name];
    if (!appDir) return res.status(404).json({ error: `Application ${name} not found` });
    
    const command = `cd ${appDir} && docker compose logs --tail 100`;
    const { stdout } = await executeSSHCommand(command);
    res.json({ logs: stdout });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Setup steps exposed in the UI. Mutating TrueNAS steps (marked `mutating`) are
// dry-run by default in the UI; backup/site stay manual.
const SETUP_STEPS = [
  { id: 'truenas-maintenance', file: 'maintenance.yml', icon: '🗄️', label: '0. Configure TrueNAS (datasets, SMB/NFS shares)',
    description: 'Creates missing datasets and shares, enables SMB/NFS, and may recreate shares. Managed NFS exports map client root to root:wheel; restrict access to trusted clients. Review the dry-run first.', target: 'truenas', mutating: true },

  { id: 'install', file: 'install.yml', icon: '🛠️', label: '1. Install Ubuntu server', gateLabel: '0 → 1 quality gate',
    description: 'Installs Docker, NVIDIA toolkit and mounts on the Ubuntu host.', target: 'ubuntu' },
  { id: 'install-ollama', file: 'install-ollama.yml', icon: '🤖', label: '1b. Install Ollama', gateLabel: '1 → 1b quality gate',
    description: 'Installs the native Ollama service (port 11434) and pulls the default models; allow several GB of disk space.', target: 'ubuntu' },
  { id: 'deploy-apps', file: 'deploy-selected.yml', icon: '🚀', label: '2. Deploy applications', gateLabel: '1b → 2 quality gate',
    description: 'Deploys the checked applications on Ubuntu after validating their prepared configurations.', target: 'ubuntu' },
  { id: '3d-printer', file: '3d-printer.yml', icon: '🖨️', label: '3. Set up 3D printer', gateLabel: '2 → 3 quality gate',
    description: 'Installs Klipper, Moonraker and Mainsail. Needs a valid printer.cfg.', target: '3d_printer' },
  { id: 'test-suite', icon: '✅', label: '4. Run final test suite', gateLabel: 'Quality gate before test suites',
    description: 'Runs the Playwright test suite after the infrastructure quality gates pass.', target: 'manager', finalTest: true },
  { id: 'continue-windows', file: 'configure-continue-windows.yml', icon: '💻', label: 'Configure Continue on this Windows PC', gateLabel: 'Quality gate before Continue setup',
    description: 'Creates a Continue configuration for the manager PC using qwen3:8b on the Ubuntu Ollama API; does not install the IntelliJ plugin or overwrite an existing configuration.', target: 'localhost', windowsController: true }
];
let setupRunning = null;
let setupStarting = false;
// "Run all" chain, driven by the server so it survives UI tab changes.
let setupQueue = null;

const advanceSetupQueue = (success) => {
  const queue = setupQueue;
  if (!queue) return;
  const next = success ? queue.remaining.shift() : null;
  if (!next) {
    setupQueue = null;
    return;
  }
  startSetupStep(next, queue.check, true, queue.apps).then((refusal) => {
    if (!refusal) return;
    setupQueue = null;
    io.emit('command:output', { type: 'stderr', data: `Run all stopped before "${next.id}": ${refusal.body.error}\n` });
    io.emit('setup:done', { id: next.id, success: false });
  }).catch((error) => {
    console.error('Setup queue failed:', error);
    setupQueue = null;
    io.emit('command:output', { type: 'stderr', data: 'Setup stopped: quality gate evaluation failed. See manager logs.\n' });
    io.emit('setup:done', { id: next.id, success: false });
  });
};

const IS_WINDOWS = process.platform === 'win32';
const ANSIBLE_DIR = path.join(REPO_ROOT, 'ansible');

const probe = (cmd, args) =>
  new Promise((resolve) => {
    execFile(cmd, args, { timeout: 20000, windowsHide: true }, (err) => resolve(!err));
  });

// The default WSL distro is often docker-desktop (no apt); pick a real one instead.
const getWslDistro = () =>
  new Promise((resolve) => {
    if (!IS_WINDOWS) return resolve(null);
    execFile('wsl.exe', ['-l', '-q'], { encoding: 'buffer', timeout: 20000, windowsHide: true }, (err, out) => {
      if (err) return resolve(null);
      const names = out.toString('utf16le').replace(/\0/g, '').split(/\r?\n/).map((n) => n.trim()).filter(Boolean);
      resolve(names.find((n) => !n.toLowerCase().startsWith('docker-desktop')) || null);
    });
  });

// Finds a way to run Ansible: natively, or through WSL on Windows.
const detectRunner = async () => {
  if (await probe('ansible-playbook', ['--version'])) return { mode: 'native' };
  const distro = await getWslDistro();
  if (distro && (await probe('wsl.exe', ['-d', distro, '-e', 'ansible-playbook', '--version']))) {
    return { mode: 'wsl', distro };
  }
  return null;
};

const buildCommand = (runner, playbookArgs) =>
  runner.mode === 'wsl'
    ? { cmd: 'wsl.exe', args: ['-d', runner.distro, '--cd', ANSIBLE_DIR, '-e', 'ansible-playbook', ...playbookArgs] }
    : { cmd: 'ansible-playbook', args: playbookArgs };

// Streams a child process to the console and reports completion once.
const streamProcess = ({ cmd, args, cwd, label, action, id }) => {
  setupRunning = id;
  io.emit('command:start', { app: label, action });
  io.emit('command:output', { type: 'info', data: `$ ${cmd} ${args.join(' ')}\n` });
  let finished = false;
  const finish = (success, error) => {
    if (finished) return;
    finished = true;
    setupRunning = null;
    if (success) io.emit('command:complete', { app: label, action, success: true });
    else io.emit('command:error', { app: label, error });
    io.emit('setup:done', { id, success, queued: !!setupQueue && setupQueue.remaining.length > 0 && success });
    advanceSetupQueue(success);
  };
  let noHosts = false;
  const watch = (d) => {
    if (/no hosts matched|Could not match supplied host pattern/.test(d.toString())) noHosts = true;
  };
  const child = spawn(cmd, args, { cwd, env: { ...process.env, ANSIBLE_FORCE_COLOR: '0' }, windowsHide: true });
  child.stdout.on('data', (d) => { watch(d); io.emit('command:output', { type: 'stdout', data: d.toString() }); });
  child.stderr.on('data', (d) => { watch(d); io.emit('command:output', { type: 'stderr', data: d.toString() }); });
  child.on('error', (err) => finish(false, `Could not start ${cmd}: ${err.message}`));
  child.on('close', (code) => {
    if (code === 0 && noHosts) return finish(false, 'No hosts matched – check ansible/inventory/hosts.yml');
    finish(code === 0, `${cmd} exited with code ${code}`);
  });
};

app.get('/api/setup/steps', (req, res) => {
  const windowsController = IS_WINDOWS || !!process.env.WSL_DISTRO_NAME;
  const steps = SETUP_STEPS.map((step) => ({
    ...step,
    gates: GATES_BY_STEP[step.id],
    ...(step.windowsController && !windowsController
      ? { unavailable: 'Requires the manager on Windows with WSL, or inside WSL on the Windows PC.' }
      : {})
  }));
  res.json({ steps, deployableApps: DEPLOYABLE_APPS, running: setupRunning || (setupStarting || setupQueue ? 'run-all' : null) });
});

const run = (cmd, args, timeout = 30000, cwd, input) =>
  new Promise((resolve) => {
    const child = execFile(cmd, args, { timeout, cwd, windowsHide: true, maxBuffer: 10 * 1024 * 1024 }, (err, stdout, stderr) =>
      resolve({ ok: !err, stdout: String(stdout || ''), stderr: String(stderr || ''), err })
    );
    if (input !== undefined) {
      child.stdin.on('error', () => {});
      child.stdin.end(input);
    }
  });

const tcpCheck = (host, port, timeout = 4000) =>
  new Promise((resolve) => {
    const socket = net.connect({ host, port: Number(port) });
    const done = (ok) => { socket.destroy(); resolve(ok); };
    socket.setTimeout(timeout);
    socket.once('connect', () => done(true));
    socket.once('timeout', () => done(false));
    socket.once('error', () => done(false));
  });

// Runs a command in the same environment Ansible uses (native or WSL).
const inRunner = (runner, cmd, args, timeout, input) =>
  runner.mode === 'wsl'
    ? run('wsl.exe', ['-d', runner.distro, '--cd', ANSIBLE_DIR, '-e', cmd, ...args], timeout, undefined, input)
    : run(cmd, args, timeout, ANSIBLE_DIR, input);

app.get('/api/server-stats', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const runner = await detectRunner();
  if (!runner) return res.status(503).json({ error: 'Ansible is unavailable. Install it from Prerequisites, then try again.' });
  try {
    await fs.access(path.join(ANSIBLE_DIR, 'inventory', 'hosts.yml'));
  } catch {
    return res.status(503).json({ error: 'Inventory missing. Copy ansible/inventory/hosts.example.yml to hosts.yml and configure your servers.' });
  }
  const inventory = await inRunner(runner, 'ansible-inventory', ['-i', 'inventory/hosts.yml', '--list'], 30000);
  if (!inventory.ok) return res.status(503).json({ error: 'Cannot read the inventory. Check its configuration in Prerequisites.' });
  let hostvars;
  try {
    hostvars = JSON.parse(inventory.stdout)._meta.hostvars;
    if (!hostvars || typeof hostvars !== 'object' || Array.isArray(hostvars)) {
      console.error('Missing host variables');
    }
  } catch (error) {
    return res.status(503).json({ error: 'Cannot parse the inventory. Check its configuration in Prerequisites.' });
  }
  const servers = await collectServerStats(hostvars, (args, input) => inRunner(runner, 'ssh', args, 20000, input));
  res.json({ servers, collectedAt: new Date().toISOString() });
});

app.get('/api/mounts/check', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const runner = await detectRunner();
  if (!runner) return res.json({ ok: false, reason: 'runner' });
  res.json(await checkMounts(
    { host: UBUNTU_HOST, user: UBUNTU_USER, port: UBUNTU_PORT, keyFile: UBUNTU_SSH_KEY },
    (args, input) => inRunner(runner, 'ssh', args, 60000, input)
  ));
});

app.get('/api/nfs/maproot-check', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const runner = await detectRunner();
  if (!runner) return res.json({ ok: false, reason: 'runner' });
  let plays;
  try {
    plays = parseMaintenanceConfig(await fs.readFile(path.join(ANSIBLE_DIR, 'playbooks', 'maintenance.yml'), 'utf8'));
  } catch {
    return res.json({ ok: false, reason: 'config' });
  }
  const inventory = await inRunner(runner, 'ansible-inventory', ['-i', 'inventory/hosts.yml', '--list'], 30000);
  if (!inventory.ok) return res.json({ ok: false, reason: 'inventory' });
  let parsed;
  try {
    parsed = JSON.parse(inventory.stdout);
  } catch {
    return res.json({ ok: false, reason: 'inventory' });
  }
  res.json(await checkNfsMaproot(parsed, plays, (args, input) => inRunner(runner, 'ssh', args, 20000, input)));
});

const loadTrueNasContext = async () => {
  const runner = await detectRunner();
  if (!runner) throw new Error('Ansible unavailable');
  const plays = parseMaintenanceConfig(await fs.readFile(path.join(ANSIBLE_DIR, 'playbooks', 'maintenance.yml'), 'utf8'));
  const inv = await inRunner(runner, 'ansible-inventory', ['-i', 'inventory/hosts.yml', '--list'], 30000);
  if (!inv.ok) throw new Error('Inventory unavailable');
  return { plays, inventory: JSON.parse(inv.stdout), runSsh: (args, input) => inRunner(runner, 'ssh', args, 20000, input) };
};

const readDavidUser = async () => {
  try {
    const { inventory, runSsh } = await loadTrueNasContext();
    return await checkDavidUser(inventory, runSsh);
  } catch (error) {
    console.error('TrueNAS user check failed:', error.message);
    return { ok: false, reason: 'config' };
  }
};

const readDavidAcls = async () => {
  try {
    const { inventory, plays, runSsh } = await loadTrueNasContext();
    return await checkDavidAcls(inventory, plays, runSsh);
  } catch (error) {
    console.error('TrueNAS ACL check failed:', error.message);
    return { ok: false, reason: 'config' };
  }
};

const readNfsMaproot = async () => {
  try {
    const { inventory, plays, runSsh } = await loadTrueNasContext();
    return await checkNfsMaproot(inventory, plays, runSsh);
  } catch (error) {
    console.error('TrueNAS NFS check failed:', error.message);
    return { ok: false, reason: 'config' };
  }
};

const readMounts = async () => {
  const runner = await detectRunner();
  if (!runner) return { ok: false, reason: 'runner' };
  return checkMounts(
    { host: UBUNTU_HOST, user: UBUNTU_USER, port: UBUNTU_PORT, keyFile: UBUNTU_SSH_KEY },
    (args, input) => inRunner(runner, 'ssh', args, 60000, input)
  );
};

const gateChecks = {
  'truenas-user': readDavidUser,
  'truenas-acl': readDavidAcls,
  'nfs-maproot': readNfsMaproot,
  mounts: readMounts,
  ollama: () => checkLocalOllama({ host: UBUNTU_HOST })
};

for (const [route, check] of [['user', readDavidUser], ['datasets', readDavidAcls]]) {
  app.get(`/api/truenas/david/${route}`, async (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json(await check());
  });
}

app.get('/api/setup/gates/:id', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  if (!SETUP_STEPS.some((step) => step.id === req.params.id)) return res.status(404).json({ error: 'Unknown setup step' });
  const checks = await evaluateGates(req.params.id, gateChecks, { stopOnFailure: false });
  res.json({ ok: checks.every((check) => check.ok), checks });
});

// Full prerequisite report shown on the start page.
app.get('/api/prereqs', async (req, res) => {
  const checks = [];
  const add = (group, id, label, status, detail, fix) =>
    checks.push({ group, id, label, status, detail, fix });

  const runner = await detectRunner();
  if (runner) {
    add('Local tools', 'ansible', 'Ansible installed', 'ok',
      runner.mode === 'wsl' ? `Found in WSL (${runner.distro})` : 'Found on PATH');
  } else {
    const distro = await getWslDistro();
    add('Local tools', 'ansible', 'Ansible installed', 'fail', 'ansible-playbook not found',
      IS_WINDOWS && !distro ? 'Install WSL: "wsl --install -d Ubuntu" (admin PowerShell), then re-check.' : 'repair');
  }

  const inventoryPath = path.join(ANSIBLE_DIR, 'inventory', 'hosts.yml');
  const secretsPath = path.join(ANSIBLE_DIR, 'group_vars', 'ubuntu-server', 'local-secrets.yml');
  const exists = (p) => fs.access(p).then(() => true, () => false);
  const hasInventory = await exists(inventoryPath);
  add('Configuration', 'inventory', 'Inventory file (ansible/inventory/hosts.yml)', hasInventory ? 'ok' : 'fail',
    hasInventory ? 'Present' : 'Missing', hasInventory ? undefined : 'Copy inventory/hosts.example.yml to hosts.yml and set your IPs.');
  const hasSecrets = await exists(secretsPath);
  add('Configuration', 'secrets', 'Ubuntu secrets (local-secrets.yml)', hasSecrets ? 'ok' : 'fail',
    hasSecrets ? 'Present' : 'Missing',
    hasSecrets ? undefined : 'Copy local-secrets.example.yml to local-secrets.yml and fill in the values.');

  if (!runner || !hasInventory) {
    add('Servers', 'servers', 'Server checks', 'skip',
      !runner ? 'Needs Ansible to read the inventory' : 'Needs the inventory file');
    return res.json({ checks });
  }

  const inv = await inRunner(runner, 'ansible-inventory', ['-i', 'inventory/hosts.yml', '--list'], 30000);
  let hostvars = {};
  let groups = {};
  try {
    const parsed = JSON.parse(inv.stdout);
    hostvars = parsed._meta?.hostvars || {};
    groups = parsed;
  } catch {
    add('Servers', 'servers', 'Read inventory', 'fail', 'ansible-inventory could not parse hosts.yml');
    return res.json({ checks });
  }

  const hostGroup = {};
  for (const [g, def] of Object.entries(groups)) {
    if (g === '_meta' || g === 'all' || g === 'ungrouped') continue;
    for (const h of def.hosts || []) (hostGroup[h] ||= []).push(g);
  }

  await Promise.all(
    Object.entries(hostvars).map(async ([name, vars]) => {
      const group = `Server: ${name} (${hostGroup[name]?.join(', ') || 'ungrouped'})`;
      const host = vars.ansible_host || name;
      const port = vars.ansible_port || 22;
      const user = vars.ansible_user || 'root';
      const reachable = await tcpCheck(host, port);
      add(group, `${name}-net`, `Reachable on ${host}:${port}`, reachable ? 'ok' : 'fail',
        reachable ? 'TCP connection works' : 'No answer – is the host on and on the LAN?');
      if (!reachable) {
        add(group, `${name}-ssh`, `SSH login as ${user}`, 'skip', 'Host not reachable');
        return;
      }
      const sshArgs = ['-o', 'BatchMode=yes', '-o', 'ConnectTimeout=6', '-o', 'StrictHostKeyChecking=accept-new', '-p', String(port)];
      if (vars.ansible_ssh_private_key_file) {
        // Same strictness as Ansible: only the inventory key, never ssh's default keys.
        const keyPath = vars.ansible_ssh_private_key_file;
        const keyExists = await inRunner(runner, 'sh', ['-c', `test -f ${keyPath.replace(/^~/, '"$HOME"')}`], 10000);
        if (!keyExists.ok) {
          add(group, `${name}-ssh`, `SSH key login as ${user}`, 'fail', `Key file not found: ${keyPath}`,
            `Copy the key into the environment running Ansible (WSL: ~/.ssh, chmod 600) or point ansible_ssh_private_key_file in hosts.yml to an existing key.`);
          return;
        }
        sshArgs.push('-o', 'IdentitiesOnly=yes', '-i', keyPath);
      }
      sshArgs.push(`${user}@${host}`, 'true');
      const ssh = await inRunner(runner, 'ssh', sshArgs, 20000);
      const msg = (ssh.stderr || '').trim().split('\n').pop();
      add(group, `${name}-ssh`, `SSH key login as ${user}`, ssh.ok ? 'ok' : 'fail',
        ssh.ok ? 'Key accepted' : msg || 'SSH failed',
        ssh.ok ? undefined : /Permission denied/.test(msg)
          ? 'Authorize your public key on the host and make sure the key file exists in WSL (~/.ssh, chmod 600).'
          : /No such file|not accessible/.test(msg) ? 'Key file missing in the environment running Ansible.' : undefined);
    })
  );

  res.json({ checks });
});

// Reports whether Ansible is usable and whether it can be repaired automatically.
app.get('/api/setup/preflight', async (req, res) => {
  const runner = await detectRunner();
  if (runner) return res.json({ ready: true, mode: runner.mode });
  const distro = await getWslDistro();
  const wslAvailable = IS_WINDOWS && !!distro && (await probe('wsl.exe', ['-d', distro, '-e', 'true']));
  const canRepair = IS_WINDOWS ? wslAvailable : await probe('python3', ['-m', 'pip', '--version']);
  let hint = null;
  if (IS_WINDOWS && !wslAvailable) {
    hint = 'WSL is not installed. Open an administrator PowerShell, run "wsl --install -d Ubuntu", reboot, then click Re-check.';
  } else if (!canRepair) {
    hint = 'Install Ansible manually (e.g. "sudo apt install ansible") then click Re-check.';
  }
  res.json({ ready: false, canRepair, hint });
});

// Installs Ansible: inside WSL (as root) on Windows, via pip --user elsewhere.
app.post('/api/setup/repair', async (req, res) => {
  if (setupRunning || setupStarting || setupQueue) return res.status(409).json({ error: 'Another setup action is already running' });
  const label = 'Install Ansible';
  if (IS_WINDOWS) {
    const distro = await getWslDistro();
    if (!distro || !(await probe('wsl.exe', ['-d', distro, '-e', 'true']))) {
      return res.status(412).json({ error: 'No usable WSL distro (e.g. Ubuntu) found; see the hint in Setup & Tests.' });
    }
    streamProcess({
      cmd: 'wsl.exe',
      args: ['-d', distro, '-u', 'root', '-e', 'sh', '-c', 'apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y ansible'],
      cwd: REPO_ROOT, label, action: 'repair', id: 'repair'
    });
  } else {
    streamProcess({
      cmd: 'python3', args: ['-m', 'pip', 'install', '--user', 'ansible'],
      cwd: REPO_ROOT, label, action: 'repair', id: 'repair'
    });
  }
  res.json({ started: true });
});

// Validates and starts one setup step. Returns { status, body } on refusal, null once started.
const startSetupStep = async (step, check, fromQueue = false, apps = null) => {
  if (setupRunning || setupStarting || (setupQueue && !fromQueue)) return { status: 409, body: { error: 'Another setup action is already running' } };
  if (step.id === 'deploy-apps' && !validDeploymentSelection(apps)) {
    return { status: 400, body: { error: 'Select at least one known application without duplicates before deployment.' } };
  }
  setupStarting = true;
  try {
  const gates = await evaluateGates(step.id, gateChecks, { stopOnFailure: !check });
  const failed = gates.filter((gate) => !gate.ok);
  if (failed.length) {
    const message = `Quality gate "${failed[0].id}" failed (${failed[0].reason || 'check failed'}). Run the quality gate before this action in Setup & Tests, resolve the issue, then retry.`;
    if (!check) return { status: 412, body: { error: message, code: 'QUALITY_GATE_FAILED', gates } };
    for (const gate of failed) {
      io.emit('command:output', { type: 'stderr', data: `Dry-run warning: quality gate "${gate.id}" failed (${gate.reason || 'check failed'}).\n` });
    }
  }

  if (step.finalTest) {
    setupRunning = step.id;
    io.emit('command:start', { app: step.label, action: check ? 'dry-run' : 'test' });
    setImmediate(async () => {
      let success = true;
      if (check) {
        io.emit('command:output', { type: 'info', data: 'Dry-run: final test suite not executed.\n' });
      } else {
        const result = await testRunner.run();
        success = !!result.results && result.results.stats?.unexpected === 0 && result.results.stats?.expected > 0;
        if (!success) io.emit('command:output', { type: 'stderr', data: 'Final test suite failed or could not start. Open Setup & Tests for details.\n' });
      }
      setupRunning = null;
      io.emit('setup:done', { id: step.id, success });
      advanceSetupQueue(success);
    });
    return null;
  }

  if (step.target === 'ubuntu') {
    const secrets = path.join(ANSIBLE_DIR, 'group_vars', 'ubuntu-server', 'local-secrets.yml');
    try {
      await fs.access(secrets);
    } catch {
      return { status: 412, body: {
        error: 'Missing ansible/group_vars/ubuntu-server/local-secrets.yml. Copy local-secrets.example.yml to local-secrets.yml and fill in the values.'
      } };
    }
  }

  const runner = await detectRunner();
  if (!runner) {
    return { status: 412, body: { error: 'Ansible is not installed', code: 'ANSIBLE_MISSING' } };
  }

  if (step.windowsController) {
    if ((!IS_WINDOWS && !process.env.WSL_DISTRO_NAME) || (IS_WINDOWS && runner.mode !== 'wsl') ||
        !(await inRunner(runner, 'which', ['powershell.exe'], 10000)).ok ||
        !(await inRunner(runner, 'which', ['wslpath'], 10000)).ok) {
      return { status: 412, body: { error: 'Windows controller setup requires Ansible in WSL with Windows interoperability enabled.' } };
    }
  } else {
    const inventory = path.join(ANSIBLE_DIR, 'inventory', 'hosts.yml');
    try {
      await fs.access(inventory);
    } catch {
      return { status: 412, body: {
        error: 'Missing ansible/inventory/hosts.yml. Copy inventory/hosts.example.yml to hosts.yml and set your host IPs.'
      } };
    }
  }

  const args = [`playbooks/${step.file}`, '-i', step.windowsController ? 'localhost,' : 'inventory/hosts.yml'];
  if (step.id === 'deploy-apps') args.push('-e', `selected_apps_csv=${apps.join(',')}`);
  if (step.windowsController) {
    if (!/^[a-zA-Z0-9][a-zA-Z0-9.-]*$/.test(UBUNTU_HOST) || ['localhost', '127.0.0.1', '0.0.0.0'].includes(UBUNTU_HOST.toLowerCase())) {
      return { status: 412, body: { error: 'Set UBUNTU_HOST to the Ubuntu server LAN address or DNS name before configuring a Windows client.' } };
    }
    args.push('-e', `continue_ollama_host=${UBUNTU_HOST}`);
  }
  if (check) args.push('--check', '--diff');
  if (process.env.ANSIBLE_VAULT_PASSWORD_FILE) {
    args.push('--vault-password-file', process.env.ANSIBLE_VAULT_PASSWORD_FILE);
  }

  if (setupRunning) return { status: 409, body: { error: `"${setupRunning}" is already running` } };
  const { cmd, args: fullArgs } = buildCommand(runner, args);
  streamProcess({
    cmd, args: fullArgs, cwd: ANSIBLE_DIR,
    label: step.label, action: check ? 'dry-run' : 'run', id: step.id
  });
  return null;
  } finally {
    setupStarting = false;
  }
};

app.post('/api/setup/run-all', async (req, res) => {
  const check = !!req.body?.check;
  const apps = req.body?.apps;
  if (!validDeploymentSelection(apps)) return res.status(400).json({ error: 'Select at least one known application without duplicates before running setup.' });
  const steps = SETUP_STEPS.filter((s) => !s.windowsController && !s.finalTest);
  const refusal = await startSetupStep(steps[0], check);
  if (refusal) return res.status(refusal.status).json(refusal.body);
  setupQueue = { check, apps: [...apps], remaining: steps.slice(1) };
  res.json({ started: true, steps: steps.map((s) => s.id) });
});

app.post('/api/setup/:id/run', async (req, res) => {
  const step = SETUP_STEPS.find((s) => s.id === req.params.id);
  if (!step) return res.status(404).json({ error: 'Unknown setup step' });
  const refusal = await startSetupStep(step, !!req.body?.check, false, req.body?.apps);
  if (refusal) return res.status(refusal.status).json(refusal.body);
  res.json({ started: true });
});

const testRunner = createTestRunner({
  emit: (event, data) => io.emit(event, data),
  execute: async () => {
    const reportsDir = path.join(REPO_ROOT, 'reports');
    await fs.mkdir(reportsDir, { recursive: true });
    const resultsFile = path.join(reportsDir, 'test-results.json');
    let executionError = null;
    try {
      await execAsync(
        `npx playwright test --reporter=json > "${path.join(reportsDir, 'test-results.json')}"`,
        {
          shell: true,
          cwd: REPO_ROOT,
          env: { ...process.env, MANAGER_TEST_BASE_URL: `http://localhost:${PORT}` }
        }
      );
    } catch (error) {
      executionError = error;
    }
    let report;
    try {
      report = JSON.parse(await fs.readFile(resultsFile, 'utf-8'));
    } catch (error) {
      throw executionError || error;
    }
    if (executionError && (executionError.code !== 1 || !report.stats || !Array.isArray(report.suites) || !report.stats.unexpected)) {
      throw executionError;
    }
    return report;
  }
});

app.get('/api/test/status', (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json(testRunner.status());
});

app.post('/api/test/run', async (req, res) => {
  const result = await testRunner.run();
  if (result.conflict) return res.status(409).json({ error: 'Tests are already running. Wait for them to finish before starting another run.' });
  if (result.error) return res.status(500).json({ error: result.error });
  res.json(result.results);
});

// Get test results
app.get('/api/test/results', async (req, res) => {
  try {
    const resultsFile = path.join(REPO_ROOT, 'reports', 'test-results.json');
    const results = JSON.parse(await fs.readFile(resultsFile, 'utf-8'));
    res.json(results);
  } catch (error) {
    if (error.code === 'ENOENT') return res.status(404).json({ error: 'No test results yet. Run the tests to create a report.' });
    console.error('Could not read test results:', error);
    res.status(500).json({ error: 'Could not read the test report. Run the tests again or check the manager logs.' });
  }
});

// Serve test reports
app.use('/reports', express.static(path.join(REPO_ROOT, 'reports')));

// WebSocket events
io.on('connection', (socket) => {
  console.log('Client connected:', socket.id);
  socket.on('disconnect', () => console.log('Client disconnected:', socket.id));
});

// SPA fallback
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../ui/dist/index.html'));
});

// Start server
server.listen(PORT, () => {
  console.log(`🚀 Manager API running on http://localhost:${PORT}`);
  console.log(`📡 Connecting to Ubuntu: ${UBUNTU_USER}@${UBUNTU_HOST}:${UBUNTU_PORT}`);
  console.log(`🐳 Frigate: ${FRIGATE_DIR}`);
  console.log('🧠 Ollama: native systemd service');
  console.log(`📄 Paperless: ${PAPERLESS_DIR}`);
});
