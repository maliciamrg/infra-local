---
name: add-docker-app
description: Add a new optional Docker Compose application to the home lab (docker/<app>), including dashboard tile, deployment hooks, env template and Dashy entry. Use when asked to add, onboard or deploy a new docker app.
---

# Add a Docker app

Apps are discovered from `docker/*/compose.yml`. Nothing is listed by hand in
the API, UI, `deploy-selected.yml` or Dashy: creating the folder is enough.

## Steps

1. Create `docker/<app>/compose.yml`:
   - Add a top-level `x-dashboard:` block before `services:`
     (`label`, `icon`, `protocol: https` only if the app serves HTTPS, and
     `status_codes: "401"` if its front page answers with a login error, so
     Dashy does not show it red).
   - `container_name` must equal the folder name; `restart: unless-stopped`.
   - Publish the web port as `"${APP_PORT:?set APP_PORT}:<internal>"` (the
     first published port is used for the Open link and the Dashy entry).
     Check free ports on Ubuntu first (`ss -ltn`, `docker ps`); 80, 8000, 9443,
     11434 and 8010 are taken. Never assign one automatically.
   - Data under `/srv/<app>/...`; PostgreSQL never on SMB/CIFS.
2. Create `docker/<app>/.env.example` with placeholders only (`APP_PORT=`).
   Real `.env` files are never committed.
3. Reserved names: `ollama` and `portainer` are standalone, not compose apps.
4. Only if the app needs extra work, add optional hooks:
   - `ansible/tasks/apps/<app>/pre.yml` (before files are copied) and/or
     `post.yml` (after `docker compose up`). Use `no_log: true` for secrets.
   - `ansible/templates/<app>.env.j2` to render `.env` from Vault instead of
     the repository `.env` (secrets in `ansible/group_vars/.../*.vault.example.yml`).
   - Reference examples: `ansible/tasks/apps/frigate/pre.yml`,
     `ansible/tasks/apps/dashy/pre.yml`.
5. Docs: mention special behavior in `docker/README.md`.

## Validate

- `docker compose -f docker/<app>/compose.yml config --quiet` (with a temp env).
- `node --test tests\optional-apps.node.js` (checks label and container name).
- Ansible runs only in WSL: `wsl -d Ubuntu -e sh -c "cd /mnt/c/.../ansible/playbooks && ansible-playbook deploy-selected.yml -e selected_apps_csv=<app> --check"`.
- Dashboard "Open" links use `UBUNTU_HOST` from `/api/config`, never localhost.

See also the `managed-apps` skill for standalone apps (Ollama, Portainer).
