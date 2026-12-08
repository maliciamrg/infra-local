---
name: prerequisite-checks
description: Add, change or debug prerequisite checks in the Home Lab Manager (Ansible installed, inventory/secrets present, server reachability, SSH key login). Use when a setup step fails for environmental reasons or when a new requirement should be verified before running playbooks.
---

# Prerequisite checks

Prerequisites are verified by `GET /api/prereqs` in `api/server.js` and shown by
`ui/src/components/Prerequisites.jsx` (the first tab). `GET /api/setup/preflight`
and `POST /api/setup/repair` handle the Ansible install/repair path.

## Current checks (in order)
1. **Local tools**: `detectRunner()` finds `ansible-playbook` natively or inside WSL.
2. **Configuration**: `ansible/inventory/hosts.yml` and
   `ansible/group_vars/ubuntu-server/local-secrets.yml` exist.
3. **Per server** (read from `ansible-inventory -i inventory/hosts.yml --list`):
   TCP reachability on `ansible_host:ansible_port`, then a non-interactive
   `ssh -o BatchMode=yes ... true` using the inventory key and user.

## Adding a check
- Push with `add(group, id, label, status, detail, fix)` where status is
  `ok | fail | warn | skip`. Use `skip` when a dependency check already failed.
- `fix` is a short human hint; the special value `'repair'` shows the
  "Repair automatically" button (Ansible install only).
- Group names `Local tools` and `Configuration` sort first; server groups follow.
- Keep checks read-only and fast (timeouts <= 30s); run per-host checks in parallel.
- Run SSH/Ansible commands through `inRunner(runner, cmd, args)` so they execute in the
  same environment as playbooks (native or WSL, `cwd` = `ansible/`).

## Gotchas
- On Windows the default WSL distro may be `docker-desktop` (no apt); always use
  `getWslDistro()`. `wsl -l -q` output is UTF-16.
- Keys in the inventory (`~/.ssh/...`) resolve inside WSL, not on Windows.
- Playbooks are always run with `-i inventory/hosts.yml`; "no hosts matched" is a failure.
- Never print or log secrets; never run checks that mutate TrueNAS, ZFS or shares.

## Validate
```powershell
node --check api\server.js
cd ui; npx vite build
# start the API on a spare port and inspect:
$env:MANAGER_PORT=3055; node api\server.js   # then GET http://localhost:3055/api/prereqs
```
