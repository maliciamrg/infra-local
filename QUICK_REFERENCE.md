# Quick Reference Card

## Architecture at a Glance

```
Your Laptop                    Ubuntu Host (192.168.1.35)
┌─────────────────────┐       ┌──────────────────────────┐
│ http://localhost:300│ SSH   │ Docker Applications      │
│ React Dashboard ◄───────────► Frigate, Ollama, Paper   │
│ Express API         │       │                          │
│ ED25519 Key Auth    │       │ /srv/frigate/.env        │
└─────────────────────┘       │ /srv/ollama/.env         │
                              │ /srv/paperless/.env      │
                              └──────────────────────────┘
```

## 5-Minute Setup

### 1. Generate SSH Key (Windows PowerShell)
```powershell
ssh-keygen -t ed25519 -f "$env:USERPROFILE\.ssh\id_ed25519_lab" -N ""
```

### 2. Copy Key to Ubuntu
```powershell
(Get-Content $env:USERPROFILE\.ssh\id_ed25519_lab.pub) | ssh root@192.168.1.35 "mkdir -p ~/.ssh && cat >> ~/.ssh/authorized_keys"
```

### 3. Edit .env Files
```
docker/frigate/.env
├─ FRIGATE_DOME01_USER = your_username
├─ FRIGATE_DOME01_PASSWORD = your_password
├─ FRIGATE_GARAGE_USER = your_username
├─ FRIGATE_GARAGE_PASSWORD = your_password
└─ ... (repeat for other cameras)

docker/paperless/.env
├─ PAPERLESS_SECRET_KEY = generate_32_char_random_string
├─ PAPERLESS_ADMIN_USER = your_admin_user
├─ PAPERLESS_ADMIN_PASSWORD = your_admin_password
└─ PAPERLESS_DB_PASSWORD = your_db_password
```

### 4. Copy .env to Ubuntu
```bash
scp -i ~/.ssh/id_ed25519_lab docker/frigate/.env root@192.168.1.35:/srv/frigate/.env
scp -i ~/.ssh/id_ed25519_lab docker/ollama/.env root@192.168.1.35:/srv/ollama/.env
scp -i ~/.ssh/id_ed25519_lab docker/paperless/.env root@192.168.1.35:/srv/paperless/.env
```

### 5. Verify SSH Connection
```bash
ssh -i ~/.ssh/id_ed25519_lab root@192.168.1.35 "docker ps"
```

Should show running/stopped containers without password prompt.

### 6. Start Manager
**Windows:**
```
start.bat
```

**macOS/Linux:**
```bash
chmod +x start.sh && ./start.sh
```

### 7. Open Dashboard
```
http://localhost:3000
```

Click buttons to start/stop apps!

---

## Generated .env Files

### .env (Root Manager Config)
```env
UBUNTU_HOST=192.168.1.35
UBUNTU_USER=root
UBUNTU_SSH_KEY=~/.ssh/id_ed25519_lab
UBUNTU_PORT=22
MANAGER_PORT=3000
FRIGATE_DIR=/srv/frigate
OLLAMA_DIR=/srv/ollama
PAPERLESS_DIR=/srv/paperless
```

### docker/frigate/.env
```env
TZ=Europe/Paris
FRIGATE_CONFIG_DIR=/srv/frigate/config
FRIGATE_STORAGE_DIR=/srv/frigate/storage
FRIGATE_DOME01_USER=dome01_user
FRIGATE_DOME01_PASSWORD=dome01_password
FRIGATE_GARAGE_USER=garage_user
FRIGATE_GARAGE_PASSWORD=garage_password
FRIGATE_DOORBELL_USER=doorbell_user
FRIGATE_DOORBELL_PASSWORD=doorbell_password
FRIGATE_TAPO_USER=tapo_user
FRIGATE_TAPO_PASSWORD=tapo_password
```

### docker/ollama/.env
```env
OLLAMA_DATA_DIR=/srv/ollama
OLLAMA_HOST_PORT=11434
```

### docker/paperless/.env
```env
PAPERLESS_DATA_DIR=/srv/paperless/data
PAPERLESS_MEDIA_DIR=/srv/paperless/media
PAPERLESS_EXPORT_DIR=/srv/paperless/export
PAPERLESS_CONSUME_DIR=/srv/paperless/consume
PAPERLESS_PORT=8000
PAPERLESS_TIME_ZONE=Europe/Paris
PAPERLESS_SECRET_KEY=generate_long_random_key_here_32_chars_min
PAPERLESS_ADMIN_USER=admin
PAPERLESS_ADMIN_PASSWORD=admin_password_replace_me
PAPERLESS_DB_NAME=paperless
PAPERLESS_DB_USER=paperless
PAPERLESS_DB_PASSWORD=db_password_replace_me
```

---

## API Endpoints

| Method | Endpoint | Action |
|--------|----------|--------|
| GET | `/api/health` | Health check |
| GET | `/api/status` | Get all app status |
| POST | `/api/app/frigate/start` | Start Frigate |
| POST | `/api/app/frigate/stop` | Stop Frigate |
| POST | `/api/app/frigate/restart` | Restart Frigate |
| GET | `/api/app/frigate/logs` | Get Frigate logs |
| POST | `/api/app/ollama/start` | Start Ollama |
| POST | `/api/app/ollama/stop` | Stop Ollama |
| POST | `/api/app/paperless/start` | Start Paperless |
| POST | `/api/app/paperless/stop` | Stop Paperless |

---

## Troubleshooting

### "SSH: Permission denied (publickey)"
```bash
# Check key copied
ssh root@192.168.1.35 "cat ~/.ssh/authorized_keys"

# Fix permissions
ssh root@192.168.1.35 "chmod 600 ~/.ssh/authorized_keys"

# Regenerate key
ssh-keygen -t ed25519 -f ~/.ssh/id_ed25519_lab
```

### "Cannot reach Ubuntu host"
```bash
# Check network
ping 192.168.1.35

# Check SSH port
ssh -v -i ~/.ssh/id_ed25519_lab root@192.168.1.35

# Check both on same network
ipconfig (Windows) or ifconfig (Unix)
```

### ".env file not being applied"
```bash
# Check on Ubuntu
ssh root@192.168.1.35 "cat /srv/frigate/.env"

# Restart app
ssh root@192.168.1.35 "cd /srv/frigate && docker compose restart"

# Check env vars in container
ssh root@192.168.1.35 "docker compose -f /srv/frigate/compose.yml exec frigate env | grep FRIGATE"
```

### "Docker: command not found"
```bash
# SSH to Ubuntu and install Docker
ssh root@192.168.1.35 "apt update && apt install -y docker.io"

# Start Docker
ssh root@192.168.1.35 "systemctl start docker"

# Verify
ssh root@192.168.1.35 "docker ps"
```

---

## Dashboard Usage

**Start Tab:**
- Click ▶️ button next to app name
- Console shows "Starting..."
- Wait for "✅ Running"

**Stop Tab:**
- Click ⏹️ button next to app name
- Console shows "Stopping..."
- Wait for "❌ Stopped"

**Restart Tab:**
- Click 🔄 button next to app name
- Console shows "Restarting..."
- Wait for "✅ Running"

**Logs Tab:**
- Click "Open Logs" link
- Shows last 100 lines from container
- Real-time streaming

**Console Tab:**
- Shows all SSH command output
- Errors and warnings displayed
- Useful for debugging

---

## Important Directories on Ubuntu

```
/srv/frigate/
├── compose.yml
├── .env              ← Credentials here
├── config/
└── storage/

/srv/ollama/
├── compose.yml
└── .env

/srv/paperless/
├── compose.yml
├── .env              ← Admin/DB passwords here
├── data/
├── media/
├── export/
└── consume/
```

---

## Key Commands

```bash
# Generate SSH key
ssh-keygen -t ed25519 -f ~/.ssh/id_ed25519_lab -N ""

# Copy key to Ubuntu
ssh-copy-id -i ~/.ssh/id_ed25519_lab root@192.168.1.35

# Test SSH connection
ssh -i ~/.ssh/id_ed25519_lab root@192.168.1.35 "docker ps"

# Start manager (Windows)
start.bat

# Start manager (Unix)
./start.sh

# Access dashboard
http://localhost:3000

# Check API health
curl http://localhost:3000/api/health

# Get all app status
curl http://localhost:3000/api/status
```

---

## Security Summary

✅ **SSH Authentication**
- ED25519 key (modern & secure)
- Passwordless (key-based)
- ~/.ssh/id_ed25519_lab (local)
- ~/.ssh/authorized_keys (Ubuntu)

✅ **Credentials**
- All in .env files
- Never in code
- Never committed
- Environment-based

✅ **No Hardcoded Secrets**
- Loaded at runtime
- Rotatable anytime
- Stored safely

---

## Files Overview

| File | Purpose | Generated |
|------|---------|-----------|
| `.env` | Manager config | ✅ |
| `docker/frigate/.env` | Frigate config | ✅ |
| `docker/ollama/.env` | Ollama config | ✅ |
| `docker/paperless/.env` | Paperless config | ✅ |
| `api/server.js` | Backend (SSH-enabled) | ✅ |
| `ui/src/App.jsx` | Dashboard UI | ✅ |
| `start.bat` | Windows launcher | ✅ |
| `start.sh` | Unix launcher | ✅ |

---

## Documentation

| File | Purpose |
|------|---------|
| `SETUP_REMOTE.md` | Setup instructions (READ FIRST) |
| `REMOTE_UBUNTU.md` | Architecture & security |
| `CORRECTION.md` | What was changed |
| `AGENTS.md` | Copilot guidance |
| `QUICK_REFERENCE.md` | This file |

---

## Status Check Commands

```bash
# Check all apps on Ubuntu
ssh -i ~/.ssh/id_ed25519_lab root@192.168.1.35 "docker ps"

# Check Frigate specifically
ssh -i ~/.ssh/id_ed25519_lab root@192.168.1.35 "docker ps | grep frigate"

# Check Docker info on Ubuntu
ssh -i ~/.ssh/id_ed25519_lab root@192.168.1.35 "docker info"

# View disk usage
ssh -i ~/.ssh/id_ed25519_lab root@192.168.1.35 "docker system df"
```

---

**Everything you need to know in one place!** 🚀
