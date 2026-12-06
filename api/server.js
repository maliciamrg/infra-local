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
const io = new Server(server, {
  cors: { origin: '*' }
});

const PORT = process.env.PORT || 3000;
const REPO_ROOT = path.resolve(__dirname, '..');

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../ui/dist')));

// Store application state
const appState = new Map();
const initializeAppState = () => {
  appState.set('frigate', { running: false, status: 'unknown', lastCheck: null });
  appState.set('ollama', { running: false, status: 'unknown', lastCheck: null });
  appState.set('paperless', { running: false, status: 'unknown', lastCheck: null });
};

// Check if Docker container is running
const checkContainerStatus = async (containerName) => {
  try {
    const { stdout } = await execAsync(`docker ps --filter "name=${containerName}" --format "{{.State}}"`);
    return stdout.trim() === 'running';
  } catch (error) {
    console.error(`Error checking ${containerName}:`, error);
    return false;
  }
};

// Execute command with real-time output streaming
const executeCommand = async (command, options = {}) => {
  return new Promise((resolve, reject) => {
    const childProcess = exec(command, {
      cwd: REPO_ROOT,
      maxBuffer: 10 * 1024 * 1024,
      ...options
    });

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
        reject(new Error(`Command failed with code ${code}: ${stderr}`));
      }
    });
  });
};

// API Routes

// Get application status
app.get('/api/status', async (req, res) => {
  try {
    const status = {};
    for (const [app, _] of appState) {
      status[app] = await checkContainerStatus(app);
    }
    res.json(status);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Start application
app.post('/api/app/:name/start', async (req, res) => {
  const { name } = req.params;
  try {
    io.emit('command:start', { app: name });
    
    const compose = path.join(REPO_ROOT, 'docker', name, 'compose.yml');
    const envFile = path.join(REPO_ROOT, 'docker', name, '.env');
    
    // Check if compose file exists
    try {
      await fs.access(compose);
    } catch {
      return res.status(404).json({ error: `Application ${name} not found` });
    }

    // Build docker compose command
    let cmd = `docker compose -f "${compose}"`;
    if (await fs.access(envFile).then(() => true).catch(() => false)) {
      cmd += ` --env-file "${envFile}"`;
    }
    cmd += ' up -d';

    await executeCommand(cmd);
    
    // Wait for container to start
    await new Promise(r => setTimeout(r, 2000));
    const running = await checkContainerStatus(name);
    
    io.emit('command:complete', { app: name, success: running });
    res.json({ success: true, running });
  } catch (error) {
    io.emit('command:error', { app: name, error: error.message });
    res.status(500).json({ error: error.message });
  }
});

// Stop application
app.post('/api/app/:name/stop', async (req, res) => {
  const { name } = req.params;
  try {
    io.emit('command:start', { app: name, action: 'stop' });
    
    const compose = path.join(REPO_ROOT, 'docker', name, 'compose.yml');
    const envFile = path.join(REPO_ROOT, 'docker', name, '.env');
    
    let cmd = `docker compose -f "${compose}"`;
    if (await fs.access(envFile).then(() => true).catch(() => false)) {
      cmd += ` --env-file "${envFile}"`;
    }
    cmd += ' down';

    await executeCommand(cmd);
    
    await new Promise(r => setTimeout(r, 1000));
    const running = await checkContainerStatus(name);
    
    io.emit('command:complete', { app: name, action: 'stop', success: !running });
    res.json({ success: true, running: false });
  } catch (error) {
    io.emit('command:error', { app: name, error: error.message });
    res.status(500).json({ error: error.message });
  }
});

// Restart application
app.post('/api/app/:name/restart', async (req, res) => {
  const { name } = req.params;
  try {
    io.emit('command:start', { app: name, action: 'restart' });
    
    const compose = path.join(REPO_ROOT, 'docker', name, 'compose.yml');
    const envFile = path.join(REPO_ROOT, 'docker', name, '.env');
    
    let cmd = `docker compose -f "${compose}"`;
    if (await fs.access(envFile).then(() => true).catch(() => false)) {
      cmd += ` --env-file "${envFile}"`;
    }
    cmd += ' restart';

    await executeCommand(cmd);
    
    await new Promise(r => setTimeout(r, 2000));
    const running = await checkContainerStatus(name);
    
    io.emit('command:complete', { app: name, action: 'restart', success: running });
    res.json({ success: true, running });
  } catch (error) {
    io.emit('command:error', { app: name, error: error.message });
    res.status(500).json({ error: error.message });
  }
});

// View logs
app.get('/api/app/:name/logs', async (req, res) => {
  const { name } = req.params;
  try {
    const compose = path.join(REPO_ROOT, 'docker', name, 'compose.yml');
    const { stdout } = await execAsync(`docker compose -f "${compose}" logs --tail 100`);
    res.json({ logs: stdout });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Run tests
app.post('/api/test/run', async (req, res) => {
  try {
    io.emit('test:start');
    
    // Run Playwright tests with JSON reporter
    const reportsDir = path.join(REPO_ROOT, 'reports');
    await executeCommand(
      `npx playwright test --reporter=json > "${path.join(reportsDir, 'test-results.json')}"`,
      { shell: true }
    );
    
    // Read and return results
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

// Get test reports (HTML)
app.use('/reports', express.static(path.join(REPO_ROOT, 'reports')));

// WebSocket for real-time updates
io.on('connection', (socket) => {
  console.log('Client connected:', socket.id);
  socket.on('disconnect', () => console.log('Client disconnected:', socket.id));
});

// Fallback to index.html for SPA
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../ui/dist/index.html'));
});

// Initialize and start server
initializeAppState();
server.listen(PORT, () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
  console.log(`📊 Reports available at http://localhost:${PORT}/reports`);
});
