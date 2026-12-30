---
name: managed-apps
description: Debug or change standalone dashboard apps (Ollama, Portainer) and tile behavior. For new compose apps use add-docker-app instead (apps are auto-discovered from docker/*). Use when adding a service card, fixing an "Open" link, choosing host ports, showing first-login credentials, or checking status/start/stop behavior.
---

# Managed apps

Compose apps are auto-discovered from `docker/*/compose.yml` (see the
`add-docker-app` skill); do not add them to `api/server.js` or the UI by hand.

- `api/optional-apps.js`: discovery, `x-dashboard` metadata, generic
  start/stop/restart/logs via `composeActionCommand` (`/srv/<app>`, project `infra-<app>`).
- `api/server.js`: `/api/dashboard` builds the tile list (compose apps + standalone);
  `/api/status` is derived from it.
- `ui/src/components/Dashboard.jsx`: renders tiles from `/api/dashboard`;
  `CREDENTIAL_APPS` lists apps with a "Show login" button.

Standalone apps without a compose project go in `STANDALONE_APPS` in
`api/standalone-apps.js` (label, icon, port, protocol, loginNote): `portainer` (kind `docker`) and `ollama` (kind `systemd`, a native
service on the host already serving 11434, installed by
`ansible/playbooks/install-ollama.yml` - do not deploy the Docker Ollama next
to it). They are controlled with `docker ...` / `systemctl ...`.

Credentials: `/api/app/:name/credentials` reads them on demand over SSH (quiet
mode, not streamed to Socket.IO, never stored in the repo). Sources: Frigate
(generated password in container logs), Paperless (`PAPERLESS_ADMIN_*` in
`/srv/paperless/.env`, generated on the server at deploy time with `openssl rand`).
Apps without a readable login use `loginNote` in `api/standalone-apps.js` instead.

## Rules

- Open links use `http(s)://<host>:<port>` where host comes from `/api/config`
  (`UBUNTU_HOST`). Never hardcode `localhost`: links must work from other LAN devices.
- Verify the real protocol before choosing it: Frigate 8971 and Portainer 9443 are
  HTTPS only; plain HTTP returns 400.
- Check host ports before choosing: `ssh ... "ss -ltn"` and `docker ps`.
  In use: 80 (host web server), 8000/9443 (Portainer), 8971/8554/8555 (Frigate),
  11434 (native Ollama), 8010 (Paperless).
  Paperless uses 8010 because 8000 is Portainer's.
- Use `restart: unless-stopped`; keep data under `/srv/<app>/...`.
- Never recreate or modify working containers/volumes; back up configs first.
- Verify with `curl -sk` against `https://<UBUNTU_HOST>:<port>` from another machine,
  `docker inspect -f '{{.HostConfig.RestartPolicy.Name}}'`, and `npm run build` in `ui/`.
- SSH to the host uses `UBUNTU_USER`/`UBUNTU_SSH_KEY` from `.env`; never print secrets.
