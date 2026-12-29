# AGENTS.md

## Scope
This repository contains three distinct systems:

1. **Infrastructure Automation** (`ansible/`): Shared inventory and playbooks for TrueNAS,
   Ubuntu, and 3D printer using Ansible for idempotent configuration.
2. **Application Deployment** (`docker/`): Docker Compose services for Frigate and
   Paperless-ngx running on Ubuntu. Ollama runs as a native Ubuntu systemd service.
3. **Application Manager** (`api/`, `ui/`, `tests/`): One-click web dashboard for
   managing applications, automated testing, and visual reporting.

Treat TrueNAS, Ubuntu, and the 3D printer as separate operational areas.
TrueNAS plays must target only the `truenas` inventory group; Ubuntu plays
must target only `ubuntu`; printer plays must target only `3d_printer`. Keep
the workflow order: TrueNAS backup, maintenance, audit; Ubuntu install, then
application deployment; then 3D printer setup.

## Application Manager (Home Lab Manager)
- Located in: `api/`, `ui/`, `tests/`, `playwright.config.js`, `start.sh`, `start.bat`
- Entry point: Run `start.sh` (macOS/Linux) or `start.bat` (Windows)
- Dashboard: http://localhost:3000
- API: http://localhost:3000/api (REST endpoints)
- WebSocket: ws://localhost:3000 (real-time updates)

**Components:**
- **Backend** (`api/server.js`): Node.js + Express + Socket.IO
  - Docker Compose orchestration
  - Command execution with real-time streaming
  - RESTful API for app control
  - WebSocket for live status updates
- **Frontend** (`ui/`): React + Vite + Tailwind CSS
  - Dashboard for app management (Start/Stop/Restart)
  - Test runner with real-time progress
  - Command console with live output
  - Responsive design for mobile/tablet/desktop
- **Tests** (`tests/e2e.spec.js`): Playwright automated tests
  - End-to-end testing of all applications
  - Visual screenshots/videos
  - HTML reports with detailed results
  - Runs against localhost:3000

**Key Files & Responsibilities:**
- `api/server.js`: API endpoints, Docker commands, event streaming
- `ui/src/App.jsx`: Main React component, navigation
- `ui/src/components/Dashboard.jsx`: App status & control
- `ui/src/components/TestRunner.jsx`: Test execution & results
- `ui/src/components/CommandConsole.jsx`: Live command output
- `ui/src/index.css`: All styling (Tailwind-inspired)
- `tests/e2e.spec.js`: Complete test suite
- `package.json` (root): Monorepo scripts
- `ui/package.json`: UI dependencies
- `ui/vite.config.js`: Vite configuration
- `playwright.config.js`: Test configuration
- `start.sh`/`start.bat`: Single-command startup
- `MANAGER.md`: Complete user documentation

**Running the Manager:**
```bash
# Full setup and start
./start.sh                  # macOS/Linux
start.bat                   # Windows

# Or manual start (after npm install)
npm run api:start           # Start backend only
npm run ui:dev              # Dev mode with hot reload

# Testing
npm test                    # Run all tests
npm run test:ui             # Interactive test runner
npm run test:headed         # Visible browser
```

**Docker Integration:**
- Reads `docker/*/compose.yml` files
- Uses `.env` files in each docker app directory
- Executes `docker compose` commands directly
- No SSH passwords required (uses Docker socket)
- Streams container logs in real-time

## Operating rules
- Prefer documentation edits and example configuration files over live secrets.
- Never commit real `.env` files, keys, tokens, or host-specific credentials.
- Keep `.env.example` files as the reference for required variables.
- Do not add destructive commands or automatic modifications to TrueNAS datasets, ZFS pools, or snapshots.
- Favor read-only TrueNAS audit and inventory tasks. The maintenance playbook
  can create datasets and shares and enable/start services, so review and obtain
  explicit authorization before running or changing it.
- Prefer idempotent Ubuntu Ansible/Docker Compose changes and clearly
  documented local overrides.
- The 3D printer playbook must not run against Ubuntu or TrueNAS hosts. Keep
  its machine-specific `printer.cfg` out of generated defaults and document
  that Klipper requires a valid config and the correct MCU serial.

**Manager-specific rules:**
- All `.env` files must be in `.gitignore` (never commit secrets).
- Use `.env.example` as the template for required variables.
- Tests are read-only; they never modify data or configuration.
- Test reports are auto-generated in `reports/` (safe to commit `reports/index.html` after validation).
- Screenshots and videos are captured to `reports/screenshots/` and `reports/videos/`.
- All test data is isolated; tests clean up after themselves.
- WebSocket events are for UI updates only; no state modifications via sockets.
- API endpoints that modify state (start/stop/restart) must validate against running applications.
- Docker Compose files are canonical; do not hardcode Docker commands in the UI.

## Ubuntu and Docker guidance
- Ansible configures Ubuntu packages, Docker, and working directories.
- Docker Compose files are split by application under `docker/*/compose.yml`.
- Local service data should remain under `/srv/...` unless explicitly reconfigured.
- Keep PostgreSQL data out of SMB/CIFS paths; `paperless-db` remains local by design.
- When updating compose or env files, preserve example variables and document required secrets.

## TrueNAS guidance
- This project is defensive and audit-oriented.
- Preserve the inventory and report snapshots as static evidence.
- Use `midclt`/SSH read-only flows for audit. Do not add automatic mutation
  workflows beyond explicitly authorized maintenance tasks.
- Do not touch protected pools/datasets (`ix-apps`, `.system`, `boot-pool`) without explicit approval.
- Treat previously captured state as observational data, not guaranteed defaults.

## Required behavior for AI changes
- Keep instructions and modifications small and explicit.
- Update README or inline comments only when required by the change.
- If a task adds configuration values, prefer examples or placeholders rather than production secrets.
- Validate the smallest relevant command, such as YAML syntax checks or `docker compose config` when applicable.
- If a change impacts both infrastructure domains, document the distinction and avoid cross-contaminating operational assumptions.

## Safety reminder
This repository is for home-lab infrastructure and safe auditing. Use caution, prefer reversible and non-destructive changes, and avoid assuming a live system can be reset without review.
