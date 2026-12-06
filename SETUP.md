# 🏠 Home Lab Manager - Setup Guide

Complete setup instructions for getting the Home Lab Manager up and running.

## 📋 Prerequisites

Before you start, install these required tools:

### 1. Node.js (18+)
- Download from: https://nodejs.org/en/download/
- Choose "LTS" (Long Term Support) version
- Run the installer, accept all defaults
- Verify installation:
  ```bash
  node --version    # Should show v18.x or higher
  npm --version     # Should show 10.x or higher
  ```

### 2. Docker Desktop
- Download from: https://www.docker.com/products/docker-desktop
- Install and run Docker Desktop
- Verify Docker is running:
  ```bash
  docker --version
  docker compose version
  ```
  Both should show version numbers

### 3. Git (Optional, for version control)
- Download from: https://git-scm.com/download/win
- Run the installer with defaults

## 🚀 Installation Steps

### Step 1: Open Terminal/Command Prompt

**On Windows:**
1. Press `Win + R`
2. Type `cmd` and press Enter
3. Or use Windows Terminal (recommended)

Navigate to your project folder:
```bash
cd C:\Users\YourUsername\IdeaProjects\infra-local
```

### Step 2: Verify Files Are in Place

Check that these files exist:
```bash
dir package.json
dir start.bat
dir api\server.js
dir ui\src\App.jsx
dir tests\e2e.spec.js
```

If any files are missing, re-clone or re-create them.

### Step 3: Install Dependencies

This will download and install all required packages (~500 MB):

```bash
npm install
```

**Expected output:**
```
added XXX packages in XXs
```

Takes 1-2 minutes. The script will automatically install UI dependencies too.

### Step 4: Verify Installation

```bash
npm run type-check
```

Should complete without errors.

### Step 5: Configure Environment

Create a `.env` file by copying the example:

```bash
# Windows Command Prompt
copy .env.example .env

# Or manually create .env file with this content:
PORT=3000
NODE_ENV=development
```

## 🎯 First Start

### Option A: Automatic Startup (Recommended)

**On Windows, simply run:**
```bash
start.bat
```

This will:
1. ✅ Check all prerequisites
2. 📦 Install dependencies (if needed)
3. 🏗️ Build the web UI
4. 🚀 Start the API server
5. 📊 Show you the dashboard URL

### Option B: Manual Startup

```bash
# Terminal 1: Start API server
npm run api:start

# Terminal 2 (new window): Build and serve UI
cd ui
npm run dev
```

Then open your browser to: **http://localhost:5173**

## 🌐 Access the Dashboard

**Once the server is running, open your browser to:**

```
http://localhost:3000
```

You should see:
- 🏠 "Home Lab Manager" header
- 📊 Dashboard tab (selected by default)
- Three application cards: Frigate, Ollama, Paperless
- Action buttons: ▶ Start, 🔄 Restart, ⏹ Stop

## 📝 Test the Setup

### Test 1: Check Application Status
1. Click the **"🔄 Refresh Status"** button
2. You should see status badges (Green = Running, Gray = Stopped)

### Test 2: Start an Application
1. Click **"▶ Start"** on any application card
2. Watch the button change to "⏳ Starting..."
3. After a few seconds, status should show "● Running"
4. The "Open" link should become clickable

### Test 3: View Console Output
1. Click the **"💻 Console"** tab
2. The console should show command output from starting the app

### Test 4: Run Automated Tests
1. Click the **"✅ Tests"** tab
2. Click **"▶ Run All Tests"**
3. Watch tests execute in real-time
4. When done, review results (should show Pass/Fail summary)

## ⚙️ Configuration Files

### .env Files (DO NOT Commit)

Each application needs a `.env` file with credentials:

**docker/frigate/.env:**
```bash
FRIGATE_CONFIG_DIR=/srv/frigate/config
FRIGATE_STORAGE_DIR=/srv/frigate/storage
FRIGATE_DOME01_USER=admin
FRIGATE_DOME01_PASSWORD=your-password
```

**docker/paperless/.env:**
```bash
PAPERLESS_DB_PASSWORD=secure-password
PAPERLESS_SECRET_KEY=random-secret-key
PAPERLESS_ADMIN_PASSWORD=admin-password
```

**docker/ollama/.env:**
```bash
OLLAMA_HOST_PORT=11434
OLLAMA_DATA_DIR=/srv/ollama
```

## 🧪 Running Tests

### From the UI:
1. Go to **Tests** tab
2. Click **"▶ Run All Tests"**
3. Wait for completion
4. Click **"📊 View Full Report"** for detailed results

### From command line:
```bash
npm test                    # Run all tests
npm run test:ui             # Interactive UI
npm run test:headed         # Show browser
npm run test:debug          # Debug mode
```

## 📊 Viewing Reports

After running tests, view the HTML report:

```bash
# Automatic - click link in UI
# Or open manually:
start reports\index.html
```

## 🔧 Troubleshooting

### "Port 3000 is already in use"
```bash
# Find what's using it
netstat -ano | findstr :3000

# Kill the process (replace XXXX with PID)
taskkill /PID XXXX /F
```

### "Docker Desktop not running"
- Open Docker Desktop from Start menu
- Wait for it to fully start (shows "Engine running")
- Try again

### "npm install fails"
```bash
# Clear cache and try again
npm cache clean --force
npm install
```

### "Playwright browsers not installed"
```bash
npx playwright install
npm test
```

### "Build fails"
```bash
# Clean and rebuild
rmdir /s /q ui\dist ui\node_modules
cd ui
npm install
npm run build
cd ..
```

## 🎓 Project Structure

```
infra-local/
├── start.bat                # Click to start (Windows)
├── start.sh                 # Run to start (macOS/Linux)
├── package.json             # Root configuration
├── MANAGER.md              # Full documentation
├── SETUP.md                # This file
│
├── api/                     # Backend API
│   └── server.js           # Express server + Docker control
│
├── ui/                      # Frontend (React)
│   ├── src/
│   │   ├── App.jsx
│   │   ├── index.css
│   │   └── components/
│   ├── vite.config.js
│   └── package.json
│
├── tests/                   # Automated tests
│   └── e2e.spec.js
│
├── docker/                  # Application configs
│   ├── frigate/compose.yml
│   ├── ollama/compose.yml
│   └── paperless/compose.yml
│
└── reports/                 # Test results
    ├── index.html
    └── screenshots/
```

## 🚀 Quick Commands Reference

```bash
# Start the full application
start.bat                           # Windows
./start.sh                          # macOS/Linux

# Development mode (with hot reload)
npm run dev

# Build for production
npm run ui:build

# Run tests
npm test                            # Headless
npm run test:headed                 # With browser
npm run test:ui                     # Interactive UI

# View API
npm run api:start                   # Start API only

# Install dependencies
npm install
cd ui && npm install && cd ..

# Clean everything and restart
rmdir /s /q node_modules ui\node_modules ui\dist
npm install
```

## ✅ Verification Checklist

Before considering setup complete:

- [ ] Node.js and npm installed
- [ ] Docker Desktop running
- [ ] All files present (see Step 2)
- [ ] `npm install` completed successfully
- [ ] `.env` files created with your values
- [ ] `start.bat` runs without errors
- [ ] Dashboard loads at http://localhost:3000
- [ ] Can see application cards
- [ ] Can start/stop an application
- [ ] Tests run successfully
- [ ] HTML report viewable at http://localhost:3000/reports

## 🎉 You're Ready!

Once all checks pass, you can:

1. **Start applications** with one click
2. **Stop and restart** as needed
3. **View live logs** in the console
4. **Run automated tests** anytime
5. **Share the dashboard** with team members (localhost only)

---

For more information, see **MANAGER.md** in the project root.

**Happy deploying! 🚀**
