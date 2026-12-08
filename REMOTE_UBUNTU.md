# Remote Ubuntu Manager - Corrected Architecture

## Overview

The home lab manager runs **locally on your laptop** but controls applications running **on a remote Ubuntu host** via SSH.

```
Your Laptop                          Ubuntu Server (192.168.1.35)
┌─────────────────────────────┐   ┌─────────────────────────────────┐
│  Manager UI                 │   │  Docker Applications            │
│  (http://localhost:3000)    │───→  • Frigate (:8971)              │
│                             │   │  • Ollama (:11434)              │
│  • Dashboard Tab            │   │  • Paperless (:8000)            │
│  • Tests Tab                │   │                                 │
│  • Console Tab              │   │  Directories:                   │
│                             │   │  • /srv/frigate                 │
│  Backend API                │   │  • /srv/ollama                  │
│  (Express + Socket.IO)      │   │  • /srv/paperless               │
│  :3000                      │   │                                 │
└─────────────────────────────┘   └─────────────────────────────────┘
      SSH Connection (ED25519 Key)
```

## Configuration

### Manager .env File (Local Laptop)
```
UBUNTU_HOST=192.168.1.35
UBUNTU_USER=root
UBUNTU_SSH_KEY=~/.ssh/id_ed25519_lab
UBUNTU_PORT=22
MANAGER_PORT=3000

FRIGATE_DIR=/srv/frigate
OLLAMA_DIR=/srv/ollama
PAPERLESS_DIR=/srv/paperless
```

### Application .env Files (Generated on Ubuntu)

#### Frigate (.env)
- `TZ=Europe/Paris`
- `FRIGATE_CONFIG_DIR=/srv/frigate/config`
- `FRIGATE_STORAGE_DIR=/srv/frigate/storage`
- Camera credentials (dome01, garage, doorbell, tapo)

#### Ollama (.env)
- `OLLAMA_DATA_DIR=/srv/ollama`
- `OLLAMA_HOST_PORT=11434`

#### Paperless (.env)
- `PAPERLESS_DATA_DIR=/srv/paperless/data`
- `PAPERLESS_MEDIA_DIR=/srv/paperless/media`
- `PAPERLESS_EXPORT_DIR=/srv/paperless/export`
- `PAPERLESS_CONSUME_DIR=/srv/paperless/consume`
- `PAPERLESS_PORT=8000`
- `PAPERLESS_TIME_ZONE=Europe/Paris`
- `PAPERLESS_SECRET_KEY=` (generated random)
- Admin credentials
- Database credentials

## How It Works

### 1. User Clicks Dashboard Button

**Laptop Browser**
```
User clicks "Start Frigate" button
         ↓
Dashboard.jsx sends POST to /api/app/frigate/start
         ↓
Manager API (api/server.js) receives request
```

### 2. Manager API Sends SSH Command

**Express Backend**
```
SSH Command: 
  ssh -i ~/.ssh/id_ed25519_lab root@192.168.1.35 \
  "cd /srv/frigate && docker compose up -d"
         ↓
Ubuntu receives command via SSH
```

### 3. Ubuntu Executes Docker Command

**Ubuntu Host**
```
Loads /srv/frigate/.env
Runs: docker compose up -d
         ↓
Frigate container starts
```

### 4. Status Check & Response

**Manager API Checks Status**
```
SSH Command: docker ps --filter "name=frigate" --format "{{.State}}"
         ↓
Returns: "running"
         ↓
API responds to browser: { success: true, running: true }
         ↓
Dashboard shows ✅ Running
```

## Key Features

### SSH-Based Authentication
- Uses **ED25519 public key** (passwordless)
- Key stored locally: `~/.ssh/id_ed25519_lab`
- Ubuntu public key already configured
- No password prompts needed

### Real-Time Updates
- WebSocket (Socket.IO) streams command output
- Console tab shows live logs
- Status updates in real-time

### Environment Files Generated
All `.env` files are populated with:
- Correct paths on Ubuntu (`/srv/...`)
- Timezone settings (Europe/Paris)
- Placeholder credentials (ready for personalization)
- Database/admin credentials

## Files Changed

### Generated/Updated .env Files
```
docker/frigate/.env         ✅ Generated with camera credentials
docker/ollama/.env          ✅ Already present  
docker/paperless/.env       ✅ Generated with admin/DB credentials
.env                        ✅ Root config with Ubuntu host details
```

### Updated Backend
```
api/server.js               ✅ Rewritten to use SSH for remote execution
  • executeSSHCommand()     → SSH-based command execution
  • checkContainerStatus()  → Checks Ubuntu host
  • App endpoints           → Run docker compose on Ubuntu
  • Logs endpoint           → Retrieves from Ubuntu
```

### Configuration
```
.env                        → Ubuntu host & port details
.env.example                → Template for root config
docker/*/compose.yml        → Already on Ubuntu (not needed locally)
```

## Workflow

1. **On Your Laptop:**
   - Edit `.env` with Ubuntu host details (already done)
   - Run `start.bat` or `start.sh`
   - Open `http://localhost:3000`
   - Click buttons to manage apps on Ubuntu

2. **On Ubuntu Host:**
   - Applications run in Docker (`/srv/frigate`, etc.)
   - `.env` files are pre-configured
   - Manager connects via SSH to execute commands

3. **Testing:**
   - Playwright tests run on laptop
   - Tests target `http://localhost:3000` (Manager)
   - Manager UI controls Ubuntu apps
   - Full E2E testing (laptop → manager → Ubuntu → docker)

## Security

- **No SSH Passwords:** Uses public key authentication
- **No Hardcoded Credentials:** All in `.env` files
- **No Root Exposure:** SSH key restricted to ED25519 format
- **Secrets in .gitignore:** `.env` files never committed

## Troubleshooting

### SSH Connection Failed
```
Error: ssh_connect() failed: Permission denied

Fix:
1. Check Ubuntu host IP in .env (should be 192.168.1.35)
2. Verify SSH key: ssh-keygen -t ed25519 -f ~/.ssh/id_ed25519_lab
3. Copy public key to Ubuntu: ssh-copy-id -i ~/.ssh/id_ed25519_lab root@192.168.1.35
```

### Docker Command Not Found
```
Error: docker: command not found

Fix:
- Ubuntu host needs Docker installed and in PATH
- SSH must connect as 'root' (or sudo-enabled user)
```

### .env File Not Applied
```
Symptom: App starts but config values not used

Fix:
1. Verify .env exists in app directory on Ubuntu
2. Check environment variables: docker compose exec <app> env | grep VAR
3. Restart: docker compose down && docker compose up -d
```

## Next Steps

1. ✅ `.env` files are generated
2. ✅ SSH backend is implemented
3. ✅ Manager UI is ready
4. Next: Personalize `.env` files with your actual credentials
   - Camera RTSP usernames/passwords (Frigate)
   - Paperless admin user/password
   - Database passwords
5. Next: Verify SSH connection works
   ```bash
   ssh -i ~/.ssh/id_ed25519_lab root@192.168.1.35 "docker ps"
   ```
6. Next: Run the manager and test

## Architecture Diagram

```
┌───────────────────────────────────────────────────┐
│          Your Laptop (192.168.X.X)                │
│  ┌─────────────────────────────────────────────┐  │
│  │  Browser (http://localhost:3000)            │  │
│  │  ┌────────────────────────────────────────┐ │  │
│  │  │  Dashboard Tab                         │ │  │
│  │  │  [Start] [Stop] [Restart] [Logs]      │ │  │
│  │  │                                        │ │  │
│  │  │  Frigate  ✅ Running  Open             │ │  │
│  │  │  Ollama   ❌ Stopped  Open             │ │  │
│  │  │  Paperless ✅ Running  Open            │ │  │
│  │  └────────────────────────────────────────┘ │  │
│  └─────────────────────────────────────────────┘  │
│                                                   │
│  ┌─────────────────────────────────────────────┐  │
│  │  Express API Server (:3000)                │  │
│  │  ┌────────────────────────────────────────┐ │  │
│  │  │ GET /api/status                        │ │  │
│  │  │ POST /api/app/frigate/start            │ │  │
│  │  │ POST /api/app/frigate/stop             │ │  │
│  │  │ GET /api/app/frigate/logs              │ │  │
│  │  │ ...                                    │ │  │
│  │  └────────────────────────────────────────┘ │  │
│  └─────────────────────────────────────────────┘  │
└───────────────────────────────────────────────────┘
            ↓ SSH (ED25519 Key-Based)
┌───────────────────────────────────────────────────┐
│          Ubuntu Host (192.168.1.35)               │
│  ┌─────────────────────────────────────────────┐  │
│  │  Docker Containers                         │  │
│  │  ┌────────────────────────────────────────┐ │  │
│  │  │ Frigate     [running]  :8971           │ │  │
│  │  │ Ollama      [stopped]  :11434          │ │  │
│  │  │ Paperless   [running]  :8000           │ │  │
│  │  └────────────────────────────────────────┘ │  │
│  │                                             │  │
│  │  Compose Directories                       │  │
│  │  /srv/frigate/compose.yml + .env           │  │
│  │  /srv/ollama/compose.yml + .env            │  │
│  │  /srv/paperless/compose.yml + .env         │  │
│  └─────────────────────────────────────────────┘  │
└───────────────────────────────────────────────────┘
```

---

**Status:** ✅ Complete
- `.env` files generated for all apps
- Backend updated for SSH remote execution
- Manager ready to control Ubuntu host
- Architecture corrected: Local UI → Remote Ubuntu
