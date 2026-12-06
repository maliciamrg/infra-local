import express from 'express';
import cors from 'cors';
import { Server } from 'socket.io';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { exec } from 'child_process';
import { promisify } from 'util';
import fs from 'fs/promises';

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
const UBUNTU_SSH_KEY = process.env.UBUNTU_SSH_KEY || '~/.ssh/id_ed25519';
const UBUNTU_PORT = process.env.UBUNTU_PORT || 22;

// Docker directories on Ubuntu
const FRIGATE_DIR = process.env.FRIGATE_DIR || '/srv/frigate';
const OLLAMA_DIR = process.env.OLLAMA_DIR || '/srv/ollama';
const PAPERLESS_DIR = process.env.PAPERLESS_DIR || '/srv/paperless';

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../ui/dist')));

// Execute SSH command on Ubuntu host
const executeSSHCommand = async (command) => {
  return new Promise((resolve, reject) => {
    const sshCmd = `ssh -i ${UBUNTU_SSH_KEY} -p ${UBUNTU_PORT} ${UBUNTU_USER}@${UBUNTU_HOST} "${command.replace(/"/g, '\\"')}"`;
    
    const childProcess = exec(sshCmd, { maxBuffer: 10 * 1024 * 1024 });
    let stdout = '';
    let stderr = '';

    childProcess.stdout?.on('data', (data) => {
      stdout += data;
      io.emit('command:output', { type: 'stdout', data: data.toString() });
    });

    childProcess.stderr?.on('data', (data) => {
      stderr += data;
      io.emit('command:output', { type: 'stderr', data: data.toString() });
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

// Check if Docker container is running on Ubuntu
const checkContainerStatus = async (containerName) => {
  try {
    const command = `docker ps --filter "name=${containerName}" --format "{{.State}}"`;
    const { stdout } = await executeSSHCommand(command);
    return stdout.trim() === 'running';
  } catch (error) {
    console.error(`Error checking ${containerName}:`, error.message);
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

// Get application status
app.get('/api/status', async (req, res) => {
  try {
    const status = {
      frigate: await checkContainerStatus('frigate'),
      ollama: await checkContainerStatus('ollama'),
      paperless: await checkContainerStatus('paperless')
    };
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
      'ollama': OLLAMA_DIR,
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
      'ollama': OLLAMA_DIR,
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
      'ollama': OLLAMA_DIR,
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
      'ollama': OLLAMA_DIR,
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

// Run tests
app.post('/api/test/run', async (req, res) => {
  try {
    io.emit('test:start');
    
    const reportsDir = path.join(REPO_ROOT, 'reports');
    await fs.mkdir(reportsDir, { recursive: true });
    
    await execAsync(
      `npx playwright test --reporter=json > "${path.join(reportsDir, 'test-results.json')}"`,
      { shell: true, cwd: REPO_ROOT }
    );
    
    const resultsFile = path.join(reportsDir, 'test-results.json');
    const results = JSON.parse(await fs.readFile(resultsFile, 'utf-8'));
    
    io.emit('test:complete', { success: true });
    res.json(results);
  } catch (error) {
    io.emit('test:error', { error: error.message });
    res.status(500).json({ error: error.message });
  }
});

// Get test results
app.get('/api/test/results', async (req, res) => {
  try {
    const resultsFile = path.join(REPO_ROOT, 'reports', 'test-results.json');
    const results = JSON.parse(await fs.readFile(resultsFile, 'utf-8'));
    res.json(results);
  } catch (error) {
    res.status(500).json({ error: error.message });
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
  console.log(`🧠 Ollama: ${OLLAMA_DIR}`);
  console.log(`📄 Paperless: ${PAPERLESS_DIR}`);
});
