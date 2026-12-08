# Quick Setup - Remote Ubuntu Control

## What Changed

✅ **Before:** Manager controlled Docker on your laptop  
✅ **Now:** Manager on laptop controls Docker on Ubuntu host (192.168.1.35)

## Setup Steps (5 minutes)

### Step 1: Verify SSH Key (Windows PowerShell)

```powershell
# Check if ED25519 key exists
Test-Path $env:USERPROFILE\.ssh\id_ed25519_lab

# If not, generate it
ssh-keygen -t ed25519 -f "$env:USERPROFILE\.ssh\id_ed25519_lab" -N ""
```

### Step 2: Copy Key to Ubuntu

```powershell
# From PowerShell (Windows)
(Get-Content $env:USERPROFILE\.ssh\id_ed25519_lab.pub) | ssh root@192.168.1.35 "mkdir -p ~/.ssh && cat >> ~/.ssh/authorized_keys"

# Or manually on Ubuntu:
# cat ~/.ssh/id_ed25519_lab.pub | ssh root@192.168.1.35 'cat >> ~/.ssh/authorized_keys'
```

### Step 3: Personalize .env Files

Edit these files with actual credentials:

#### `docker/frigate/.env`
```env
FRIGATE_DOME01_USER=your_dome01_username
FRIGATE_DOME01_PASSWORD=your_dome01_password
FRIGATE_GARAGE_USER=your_garage_username
FRIGATE_GARAGE_PASSWORD=your_garage_password
FRIGATE_DOORBELL_USER=your_doorbell_username
FRIGATE_DOORBELL_PASSWORD=your_doorbell_password
FRIGATE_TAPO_USER=your_tapo_username
FRIGATE_TAPO_PASSWORD=your_tapo_password
```

#### `docker/paperless/.env`
```env
PAPERLESS_SECRET_KEY=generate_a_long_random_string_here_at_least_32_chars
PAPERLESS_ADMIN_USER=your_paperless_admin_username
PAPERLESS_ADMIN_PASSWORD=your_paperless_admin_password
PAPERLESS_DB_PASSWORD=your_database_password
```

#### `.env` (Root)
```env
UBUNTU_HOST=192.168.1.35
UBUNTU_USER=root
UBUNTU_SSH_KEY=~/.ssh/id_ed25519_lab
UBUNTU_PORT=22
MANAGER_PORT=3000
```

### Step 4: Push .env Files to Ubuntu

```bash
# Copy app .env files to Ubuntu
scp -i ~/.ssh/id_ed25519_lab docker/frigate/.env root@192.168.1.35:/srv/frigate/.env
scp -i ~/.ssh/id_ed25519_lab docker/ollama/.env root@192.168.1.35:/srv/ollama/.env
scp -i ~/.ssh/id_ed25519_lab docker/paperless/.env root@192.168.1.35:/srv/paperless/.env
```

### Step 5: Verify SSH Connection

```bash
# Test SSH connection (should show Docker version)
ssh -i ~/.ssh/id_ed25519_lab root@192.168.1.35 "docker --version"

# Should output: Docker version X.X.X, build XXXXX
```

### Step 6: Start Manager

**Windows:**
```powershell
.\start.bat
```

**macOS/Linux:**
```bash
chmod +x start.sh
./start.sh
```

### Step 7: Open Dashboard

```
http://localhost:3000
```

Click buttons to manage apps on Ubuntu!

## Verify Everything Works

### Test 1: Check Status
```
Dashboard → Status shows: Frigate, Ollama, Paperless
(May show stopped if not running yet)
```

### Test 2: Start Frigate
```
Dashboard → Click ▶ next to Frigate
Console → Should show docker compose commands
Result → "✅ Running" appears
```

### Test 3: Check Logs
```
Dashboard → Click "Logs" link
Console → Shows Frigate startup logs from Ubuntu
```

### Test 4: Stop Frigate
```
Dashboard → Click ⏹ next to Frigate
Result → "❌ Stopped" appears
```

## .env Files - What Gets Generated

| File | Generated | Contains |
|------|-----------|----------|
| `.env` | ✅ Yes | Ubuntu host config |
| `docker/frigate/.env` | ✅ Updated | Camera credentials |
| `docker/ollama/.env` | ✅ Present | LLM paths |
| `docker/paperless/.env` | ✅ Created | Admin/DB passwords |

## Connection Architecture

```
Your Laptop (Windows/Mac)
  │
  ├─→ http://localhost:3000  (React Dashboard)
  │      │
  │      └─→ http://localhost:3000  (Express API)
  │             │
  │             └─→ SSH Command
  │                  │
  └──────────────────→ Ubuntu Host (192.168.1.35)
                         │
                         ├─→ docker compose up -d
                         ├─→ docker ps
                         └─→ docker compose logs
```

## Troubleshooting

### "SSH: Permission denied (publickey)"
```
Problem: SSH key not accepted by Ubuntu
Solution:
  1. Verify key copied: ssh root@192.168.1.35 "cat ~/.ssh/authorized_keys"
  2. Check permissions: ssh root@192.168.1.35 "chmod 600 ~/.ssh/authorized_keys"
  3. Regenerate key: ssh-keygen -t ed25519 -f ~/.ssh/id_ed25519_lab
```

### "Cannot connect to Ubuntu host"
```
Problem: Ubuntu host unreachable
Solution:
  1. Check IP: ping 192.168.1.35
  2. Check SSH port: ssh -v -i ~/.ssh/id_ed25519_lab root@192.168.1.35
  3. Verify network: Both devices on same LAN
```

### "Docker: command not found"
```
Problem: Ubuntu doesn't have Docker
Solution:
  1. SSH to Ubuntu: ssh root@192.168.1.35
  2. Install Docker: apt update && apt install -y docker.io
  3. Start Docker: systemctl start docker
  4. Verify: docker ps
```

### ".env file not applied"
```
Problem: Credentials not being used
Solution:
  1. Verify on Ubuntu: cat /srv/frigate/.env | head
  2. Restart app: cd /srv/frigate && docker compose down && docker compose up -d
  3. Check env vars: docker compose exec frigate env | grep FRIGATE
```

## Security Notes

✅ **ED25519 Key**
- Secure modern algorithm
- Lives in `~/.ssh/id_ed25519_lab`
- Never committed to Git
- Never shared

✅ **.env Files**
- Contain credentials
- In `.gitignore` - never committed
- Stored locally and on Ubuntu
- Accessible only via SSH

✅ **No Passwords**
- SSH uses key-based auth (no password prompts)
- Manager runs passwordless
- Credentials in .env, not in code

## Advanced: Manual SSH Testing

```bash
# Test docker status on Ubuntu
ssh -i ~/.ssh/id_ed25519_lab root@192.168.1.35 "docker ps"

# Test docker compose on frigate
ssh -i ~/.ssh/id_ed25519_lab root@192.168.1.35 "cd /srv/frigate && docker compose status"

# View frigate logs
ssh -i ~/.ssh/id_ed25519_lab root@192.168.1.35 "cd /srv/frigate && docker compose logs"

# Start frigate
ssh -i ~/.ssh/id_ed25519_lab root@192.168.1.35 "cd /srv/frigate && docker compose up -d"

# Stop frigate
ssh -i ~/.ssh/id_ed25519_lab root@192.168.1.35 "cd /srv/frigate && docker compose down"
```

## Files Ready to Use

✅ `.env` - Root config (Ubuntu host details)  
✅ `docker/frigate/.env` - Camera credentials  
✅ `docker/ollama/.env` - LLM configuration  
✅ `docker/paperless/.env` - Admin/DB credentials  
✅ `api/server.js` - SSH-enabled backend  
✅ `ui/src/App.jsx` - React dashboard  
✅ `start.bat` / `start.sh` - One-click startup  

## What's Next

1. ✅ Personalize `.env` files with real credentials
2. ✅ Verify SSH connection
3. ✅ Run `start.bat` or `start.sh`
4. ✅ Open `http://localhost:3000`
5. ✅ Click buttons to manage Ubuntu apps!

---

**Status:** Ready to Deploy  
All .env files generated | Backend configured for SSH | UI ready
