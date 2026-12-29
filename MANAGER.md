# 🏠 Home Lab Manager

One-click application management, automated testing, and visual reporting for your home lab infrastructure.

The **2. Deploy applications** action and **Run all steps** deploy the checked
applications; all are selected by default. Prepare each non-Frigate project
first as described in [`docker/README.md`](docker/README.md), review the dry-run
and uncheck anything unwanted. The separate configuration and container checks
are read-only and do not verify application health.

## 🎯 Features

- **📊 Web Dashboard**: Beautiful, intuitive interface for managing all applications
- **🎮 One-Click Control**: Start, stop, restart applications with a single click
- **✅ Automated Testing**: Comprehensive Playwright test suite with visual reports
- **📸 Visual Verification**: Screenshots and videos of every test execution
- **🔄 Real-Time Status**: WebSocket-based live updates of application status
- **💻 Console Output**: View command output and logs in real-time
- **🔐 Passwordless Execution**: No SSH passwords required (uses Docker socket)
- **📱 Responsive UI**: Works on desktop, tablet, and mobile

## 🚀 Quick Start

### Prerequisites

- **Node.js** 18+ ([download](https://nodejs.org))
- **Docker Desktop** with Docker Compose
- **Git** for version control

### Installation & Launch

#### On Windows:
```bash
start.bat
```

#### On macOS/Linux:
```bash
chmod +x start.sh
./start.sh
```

The script will:
1. ✅ Check all prerequisites
2. 📦 Install dependencies
3. 🏗️ Build the web UI
4. 🚀 Start the API server

**Then open your browser to:** http://localhost:3000

## 📱 Web Interface

### Dashboard Tab
Manage all your applications in one place:

| Application | Features |
|-------------|----------|
| **Frigate** 📹 | AI video surveillance • Start/Stop/Restart • Direct web access |
| **Ollama** 🤖 | Local LLM runtime • API health checks • Model management |
| **Optional apps** | Select a project, including Paperless-ngx, for read-only configuration and status checks |

Each application card shows:
- **Status Badge**: Green (Running) or Gray (Stopped)
- **Quick Links**: Direct access to web interface
- **Action Buttons**: Start, Restart, Stop
- **Status Updates**: Real-time refresh of container status

Optional project status checks are in **Optional Ubuntu applications**, not
individual control cards. Select projects for deployment in step 2 of Setup;
individual lifecycle operations are described in `docker/README.md`.

The Ollama card lists the installation defaults separately from the models
actually installed. Use **List installed models** to query the Ubuntu host over
SSH; start Ollama and check SSH access if the list cannot be loaded.
Ollama is installed by **1b. Install Ollama** as a native Ubuntu systemd
service. Dashboard controls use systemd and do not manage an Ollama container.

For Continue on Windows, use **Setup → Configure Continue on this Windows PC**
with dry-run first. It writes a new configuration for the Windows user running
the manager, not necessarily the browser user, and does not overwrite a
different existing configuration. Install Continue in IntelliJ separately.
The Ollama card and Setup & Tests tab can check whether the manager can reach Ollama
and whether `qwen3:8b` is installed; they do not verify Continue itself, model
generation, or another computer's connectivity. See `ansible/README.md` for
manual configuration and firewall guidance. Ollama HTTP is unauthenticated
and unencrypted; restrict it to a trusted LAN.

The **Get server statistics** button takes a read-only snapshot of every host in
`ansible/inventory/hosts.yml`: operating system and kernel, CPU usage over one second, RAM usage, root
filesystem usage, and GPU information when available. It requires Ansible and
passwordless SSH in the same native or WSL environment used by the prerequisites
check. The inventory's `ansible_host`, `ansible_user`, `ansible_port`, and
`ansible_ssh_private_key_file` are supported; other Ansible SSH options are not
applied. Failed hosts are reported separately. The OS name is read from
`/etc/os-release` (or `/usr/lib/os-release`), and the kernel from `uname`.
Statistics rely on Linux `/proc`
and standard `awk` and `df`; NVIDIA utilization, memory, and temperature require
`nvidia-smi`, while `lspci` can identify other GPUs without usage metrics. Missing
metrics are shown as unavailable. Refresh manually for a new snapshot.

### Setup & Tests Tab

Setup actions and their preceding quality gates are listed in workflow order on
the left, with the live console on the right (stacked on smaller screens).
Run a gate to see all checks and failures before starting its setup action.
Each gate is independent and does not start setup. Results are snapshots, so
setup rechecks them before applying changes. Mount checks can trigger
automounts. Individual checks remain available below the test-suite button.
Setup defaults to dry-run and asks for confirmation;
**Run all steps** runs setup only, not the Playwright suite. Server-side
quality gates still run before applicable setup steps to prevent unsafe changes.
Check results are shown with their actions and summarized in the console.

Run automated end-to-end tests independently:

```
Run All Test Suites → Automated Test Suite → Visual Report
```

**What's Tested:**
- ✅ Installation and deployment
- ✅ Application startup and health
- ✅ Web interface accessibility
- ✅ Restart and shutdown procedures
- ✅ Error handling and recovery
- ✅ Visual screenshots of each step

**Reports Include:**
- 📊 Pass/fail summary
- 🔍 Per-test details
- 📸 Screenshots of each step
- 🎥 Video recordings on failure
- ⏱️ Execution time per test

### Console
Real-time command output and logs:

- 📌 Command start/completion messages
- ✅ Success notifications
- ❌ Error messages with details
- 💾 Auto-scroll with toggle
- 🗑️ Clear logs button

## 🧪 Running Tests

### From the UI:
1. Go to **Setup & Tests** and find **Test actions**
2. Click **▶ Run All Test Suites**
3. Watch progress in real-time
4. View detailed results
5. Click **📊 View Full Report** for HTML report

Tests launched from the dashboard use the running manager and its configured
port; they do not start a second server. Command-line tests start their own
manager on port 3000 and require that port to be free.
Only one dashboard-triggered run can execute at a time; the workspace shows
the running state and any execution error, even after switching tabs.

### From the command line:
```bash
npm test                    # Run all tests (headless)
npm run test:ui            # Interactive test UI
npm run test:headed        # Run with visible browser
npm run test:debug         # Debug mode with debugger
```

### Test Reports

Generated automatically in `reports/`:

- **`index.html`** - Full HTML report (open in browser)
- **`test-results.json`** - Machine-readable results
- **`screenshots/`** - Captured screenshots
- **`videos/`** - Recorded video traces

## 🏗️ Architecture

### Directory Structure

```
infra-local/
├── api/                      # Node.js backend API
│   └── server.js            # Express + Socket.IO server
├── ui/                       # React web interface
│   ├── src/
│   │   ├── App.jsx          # Main app component
│   │   ├── components/      # React components
│   │   │   ├── Dashboard.jsx    # App management
│   │   │   ├── TestRunner.jsx   # Test executor
│   │   │   └── CommandConsole.jsx  # Log viewer
│   │   ├── index.css        # Styling
│   │   └── main.jsx         # Entry point
│   ├── vite.config.js       # Vite build config
│   └── package.json
├── tests/                   # Playwright tests
│   └── e2e.spec.js         # E2E test suite
├── docker/                  # Docker Compose files
│   ├── frigate/
│   └── paperless/
├── ansible/                 # Ansible playbooks
├── playwright.config.js     # Playwright config
├── package.json            # Root dependencies
├── start.sh               # Launch script (Linux/macOS)
├── start.bat              # Launch script (Windows)
└── README.md
```

### Technology Stack

| Layer | Technology | Purpose |
|-------|-----------|---------|
| **Backend** | Node.js + Express | API & command execution |
| **Communication** | Socket.IO | Real-time updates |
| **Frontend** | React + Vite | Web UI |
| **Styling** | CSS3 + Flexbox | Responsive design |
| **Testing** | Playwright | E2E automation |
| **Reporting** | Playwright HTML | Visual reports |
| **Container Mgmt** | Docker Compose | App orchestration |

## 🔧 Configuration

### Environment Variables

Create a `.env` file in the root (see `.env.example`):

```bash
# Server
PORT=3000
NODE_ENV=production

# Docker applications
FRIGATE_CONFIG_DIR=/srv/frigate/config
PAPERLESS_DATA_DIR=/srv/paperless
```

### Application Configuration

Each application has its own `.env` file (DO NOT commit):

```bash
# docker/frigate/.env.example
FRIGATE_CONFIG_DIR=/srv/frigate/config
FRIGATE_STORAGE_DIR=/srv/frigate/storage
FRIGATE_DOME01_USER=admin
FRIGATE_DOME01_PASSWORD=password

# docker/paperless/.env.example
PAPERLESS_DB_PASSWORD=your-secure-password
PAPERLESS_SECRET_KEY=your-secret-key
PAPERLESS_ADMIN_PASSWORD=your-admin-password
```

**Copy and configure:**
```bash
cp docker/frigate/.env.example docker/frigate/.env
# Edit .env with your actual values
```

## 📊 API Endpoints

### Status Management

```
GET  /api/status                    # Get all app status
POST /api/app/:name/start           # Start application
POST /api/app/:name/stop            # Stop application
POST /api/app/:name/restart         # Restart application
GET  /api/app/:name/logs            # View container logs
```

### Testing

```
POST /api/test/run                  # Run test suite
GET  /api/test/results              # Get latest results
GET  /reports/*                     # HTML reports
```

## 🔌 WebSocket Events

Real-time updates via Socket.IO:

```javascript
// Server → Client
'command:output'   // {type, data}
'command:start'    // {app, action}
'command:complete' // {app, action, success}
'command:error'    // {app, error}
'test:start'       // {}
'test:complete'    // {success}
'test:error'       // {error}
```

## 🛡️ Security & Safety

### Passwordless Authentication

The manager uses Docker socket access instead of SSH passwords:

- ✅ No plaintext passwords stored
- ✅ No SSH key passphrases needed
- ✅ Credentials stay in Docker config only
- ✅ All secrets in `.env` files (not in Git)

### Best Practices

1. **Never commit** `.env` files or `.env.*.local`
2. **Use** `.env.example` as template
3. **Review** Docker Compose files before running
4. **Restrict** dashboard access to localhost only
5. **Use firewall** to block external access
6. **Keep** test data separate from production

## 📚 Usage Examples

### Start All Applications

```
1. Open http://localhost:3000
2. Click "▶ Start" on each app card
3. Wait for status to show "● Running"
4. Click the "Open" link to access each app
```

### Run Full Test Suite

```
1. Go to Setup & Tests
2. Click "▶ Run All Test Suites"
3. Watch the progress
4. View results immediately
5. Click "📊 View Full Report" for detailed HTML
```

### Debug an Issue

```
1. Go to Setup & Tests and find the Console
2. Try the action (Start/Stop/Restart)
3. View real-time output
4. Check error messages
5. Review Docker logs
```

### View Application Logs

```
# From command line:
docker compose -f docker/frigate/compose.yml logs -f

# Or use the console in Setup & Tests in the web UI
```

## 🚨 Troubleshooting

### "Port already in use"
```bash
# Find process using port
netstat -ano | findstr :3000    # Windows
lsof -i :3000                   # macOS/Linux

# Kill the process
taskkill /PID <PID> /F          # Windows
kill -9 <PID>                   # macOS/Linux
```

### "Docker command not found"
```bash
# Check Docker is running
docker ps

# On Windows: Start Docker Desktop
# On macOS/Linux: Start Docker daemon
```

### "Failed to build UI"
```bash
# Clear node_modules and reinstall
rm -rf node_modules ui/node_modules ui/dist
npm install
npm run ui:build
```

### "Tests won't run"
```bash
# Install Playwright browsers
npx playwright install

# Run with more details
npm test -- --reporter=verbose
```

## 🤝 Contributing

This project uses these conventions:

- **Code style**: ESLint + Prettier
- **Git commits**: Include issue/feature reference
- **Tests**: Add E2E tests for new features
- **Documentation**: Update README for new endpoints
- **Configuration**: Use `.env.example` for defaults

## 📝 License

This home lab project is maintained for personal infrastructure.

## 🎓 Learning Resources

### For Customization:

- **Vite Docs**: https://vitejs.dev
- **React Docs**: https://react.dev
- **Playwright Docs**: https://playwright.dev
- **Express Docs**: https://expressjs.com

### For Deployment:

- **Docker Compose Docs**: https://docs.docker.com/compose
- **Ansible Docs**: https://docs.ansible.com

## 📞 Support

For issues:

1. Check the **Troubleshooting** section above
2. Review the **Console** in **Setup & Tests** for error messages
3. Check Docker logs: `docker compose logs -f`
4. Review test reports in `reports/index.html`

---

**Happy deploying! 🚀**
