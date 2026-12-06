# 🚀 Quick Reference Card

## Start the Manager

### Windows
```bash
start.bat
```

### macOS/Linux
```bash
./start.sh
```

## Access the Dashboard

Open your browser to:
```
http://localhost:3000
```

## Tabs Overview

| Tab | Purpose |
|-----|---------|
| **📊 Dashboard** | Manage apps (Start/Stop/Restart) |
| **✅ Tests** | Run automated tests & view results |
| **💻 Console** | View real-time command output |

## Application Controls

### Dashboard Tab
- **Status Badge**: Green (Running) or Gray (Stopped)
- **▶ Start**: Launch the application
- **🔄 Restart**: Reload without stopping
- **⏹ Stop**: Shut down gracefully
- **Open**: Direct link to web interface

### Application Ports
- **Frigate**: http://localhost:8971
- **Ollama**: http://localhost:11434
- **Paperless**: http://localhost:8000

## Running Tests

### From UI
1. Click **Tests** tab
2. Click **▶ Run All Tests**
3. Wait for completion
4. Click **📊 View Full Report**

### From Command Line
```bash
npm test                    # Run all (headless)
npm run test:headed         # Show browser
npm run test:ui             # Interactive UI
npm run test:debug          # Debug mode
```

## View Test Results

After tests run:
- **Web UI**: Dashboard → Tests tab (shows summary)
- **HTML Report**: http://localhost:3000/reports/
- **Screenshots**: `reports/screenshots/`
- **Videos**: `reports/videos/`

## Configuration

### Environment Variables
Create `.env` file from `.env.example`:
```bash
copy .env.example .env              # Windows
cp .env.example .env                # macOS/Linux
```

### Application Settings
Each app has its own `.env.example`:
```
docker/frigate/.env.example
docker/ollama/.env.example
docker/paperless/.env.example
```

Copy and configure:
```bash
cp docker/frigate/.env.example docker/frigate/.env
# Edit with your credentials
```

## Troubleshooting

| Issue | Solution |
|-------|----------|
| **Port 3000 in use** | Kill process: `taskkill /PID <id> /F` |
| **Docker not running** | Start Docker Desktop |
| **npm install fails** | `npm cache clean --force && npm install` |
| **UI won't build** | `rm -rf ui/dist ui/node_modules && npm install` |
| **Tests won't run** | `npx playwright install` |

## Essential Commands

```bash
# Start services
npm run api:start                # Backend only
npm run ui:dev                   # UI dev mode
npm run dev                      # Both (Concurrently)

# Build & Deploy
npm run ui:build                 # Production build
npm run type-check              # TypeScript check

# Testing
npm test                         # All tests
npm run test:headed             # With browser
npm run test:ui                 # Interactive

# Dependencies
npm install                      # Root packages
cd ui && npm install            # UI packages
npx playwright install          # Test browsers
```

## File Locations

| What | Where |
|------|-------|
| **Dashboard** | http://localhost:3000 |
| **API** | http://localhost:3000/api |
| **Reports** | http://localhost:3000/reports |
| **API Code** | `api/server.js` |
| **UI Code** | `ui/src/` |
| **Tests** | `tests/e2e.spec.js` |
| **Docs** | `*.md` files |

## Documentation

- **MANAGER.md** - Complete user guide
- **SETUP.md** - Installation walkthrough
- **AGENTS.md** - Architecture (for developers)
- **IMPLEMENTATION.md** - What was built
- **COMPLETE.md** - Verification checklist

## API Endpoints

```bash
# Status
GET /api/status

# App Control
POST /api/app/:name/start
POST /api/app/:name/stop
POST /api/app/:name/restart

# Logs
GET /api/app/:name/logs

# Tests
POST /api/test/run
GET /api/test/results
```

## WebSocket Events

```javascript
// Server → Client
'command:output'   // {type, data}
'command:start'    // {app, action}
'command:complete' // {app, success}
'command:error'    // {app, error}
'test:start'       // {}
'test:complete'    // {success}
```

## Keyboard Shortcuts

| Key | Action |
|-----|--------|
| **F5** | Refresh status |
| **Ctrl+T** | Go to Tests |
| **Ctrl+C** | Stop server |

## Security

✅ No passwords stored  
✅ Credentials in .env (not committed)  
✅ Docker socket auth (passwordless)  
✅ No SSH keys needed  
✅ CORS localhost only  

## Performance Tips

- Keep browser DevTools closed for faster UI
- Run tests during off-peak hours
- Clear browser cache if UI feels slow
- Monitor Docker stats: `docker stats`

## Support & Help

**Check these in order:**
1. **SETUP.md** - Installation troubleshooting
2. **MANAGER.md** - Feature documentation
3. **Console tab** - Real-time error messages
4. **Test reports** - Test-specific issues

---

**Ready to manage your home lab! 🏠**

Questions? Read the comprehensive documentation in the repository.
