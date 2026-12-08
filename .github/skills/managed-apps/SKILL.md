---
name: managed-apps
description: Add, change or debug a Docker application managed by the Home Lab Manager dashboard (Frigate, Ollama, Paperless, Rancher). Use when adding a new service card, fixing an "Open" link, choosing host ports, or checking status/start/stop behavior.
---

# Managed apps

Each app needs three aligned pieces:

1. `docker/<app>/compose.yml` (+ `.env.example`), container name == app name.
   Deployed on the Ubuntu host in `/srv/<app>/compose.yml`.
2. `api/server.js`: add `<APP>_DIR` constant, an entry in `/api/status`
   (`checkContainerStatus('<name>')`) and in every `appDirs` map
   (start, stop, restart, logs).
3. `ui/src/components/Dashboard.jsx`: entry in `apps` with `name`, `label`,
   `icon`, `description`, `port`, and `protocol: 'https'` when needed.

## Rules

- Open links use `http(s)://<host>:<port>` where host comes from `/api/config`
  (`UBUNTU_HOST`). Never hardcode `localhost`: links must work from other LAN devices.
- Verify the real protocol before choosing it: Frigate 8971 and Rancher are
  HTTPS only (self-signed for Rancher); plain HTTP returns 400.
- Check host ports before choosing: `ssh ... "ss -ltn"` and `docker ps`.
  In use: 80 (host web server), 8000/9443 (Portainer), 8971/8554/8555 (Frigate),
  8080->80 and 8443->443 (Rancher). Paperless's default 8000 conflicts with Portainer.
- Use `restart: unless-stopped`; keep data under `/srv/<app>/...`.
- Never recreate or modify working containers/volumes; back up configs first.
- Verify with `curl -sk` against `https://<UBUNTU_HOST>:<port>` from another machine,
  `docker inspect -f '{{.HostConfig.RestartPolicy.Name}}'`, and `npm run build` in `ui/`.
- SSH to the host uses `UBUNTU_USER`/`UBUNTU_SSH_KEY` from `.env`; never print secrets.
