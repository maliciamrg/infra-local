# Printer Ansible roles

The printer playbook installs Klipper, Moonraker, and Mainsail on the host in
the `3d_printer` inventory group. It does not flash the MCU or create a printer
hardware configuration.

## Configure and run

From the repository root, set the printer host's SSH details in
`ansible/inventory/hosts.yml` and review `ansible/group_vars/3d_printer.yml`,
including the trusted LAN subnet. Install the collections listed in
`ansible/requirements.yml` with
`ansible-galaxy collection install -r ansible/requirements.yml`, then run:

The inventory example places `ubuntu-server` in both `ubuntu` and `3d_printer`;
define a separate printer host instead if the machines differ.

```bash
ansible-playbook ansible/playbooks/3d-printer.yml --syntax-check
ansible-playbook ansible/playbooks/3d-printer.yml --limit 3d_printer
```

If neither the current nor legacy config exists, the playbook creates a starter
`printer.cfg` containing the configured `printer_serial` and comments for the
missing hardware sections. This is not a complete printer config. Fill in and
verify the exact board and hardware settings, then set
`printer_config_approved: true` in `ansible/group_vars/3d_printer.yml` before
expecting Klipper and Moonraker to start. The approval defaults to false, so
even an existing config is not started without explicit operator approval.
Existing files are preserved. If the legacy
`/root/printer_data/config/printer.cfg` exists and the new path does not, the
playbook copies it to the new path but does not approve or start it.

Mainsail is served by Nginx on port 80. Moonraker listens on localhost only;
access it through Mainsail's Nginx proxy, not directly on port 7125. Restrict
access to the Mainsail web server to the trusted LAN using the host/network
firewall, and do not expose it to the Internet.

Before printing, verify the MCU serial, board and wiring settings, axes,
endstops, temperatures, and movement direction. Calibrate Z-offset and the
first layer manually. The playbook does not migrate gcodes or history.

## Ollama (Ubuntu)

`playbooks/install-ollama.yml` (also imported by `site.yml` after `install.yml`)
installs Ollama as a native systemd service with the official installer, exposes
it on port 11434 through a drop-in (`OLLAMA_HOST`), enables it at boot and pulls
the models listed in `ollama_models` when missing. It is idempotent and never
removes models. By default, it installs `llama3.1:8b`, `qwen2.5-coder:7b`
and `qwen3:8b`; downloading them requires several gigabytes of free disk space
and an internet connection. Ollama has no authentication: keep it on the trusted LAN.

```bash
ansible-playbook ansible/playbooks/install-ollama.yml --syntax-check
ansible-playbook ansible/playbooks/install-ollama.yml --limit ubuntu
```

## OpenCode on the Windows controller

The optional `playbooks/install-opencode-windows.yml` runs locally from WSL,
using the Windows account that launched WSL. It does not install Ollama on
Windows or modify the Ubuntu service. It requires WSL interoperability,
Windows Package Manager (`winget`), internet access and any permissions needed
by the Node.js installer. From the repository root in WSL, run:

Alternatively, in the manager open **Setup** and use **Install OpenCode on this
Windows PC**. The Ollama dashboard card links to Setup. Start with the dry run,
then disable dry-run and confirm to install on the Windows machine running the
manager (which may be different from the device displaying the dashboard).
The SSH tunnel is a separate manual step.

```bash
ansible-playbook ansible/playbooks/install-opencode-windows.yml --check
ansible-playbook ansible/playbooks/install-opencode-windows.yml
```

The playbook installs Node.js LTS if missing, installs `opencode-ai` globally
with npm if missing, and creates `~/.config/opencode/opencode.json` for the
Windows user. It registers `qwen2.5-coder:7b` and `qwen3:8b` explicitly: they
must already be pulled on the Ubuntu server. It never replaces an existing
OpenCode JSON or JSONC configuration; if one exists, add the provider manually
using the [Ollama OpenCode guide](https://docs.ollama.com/integrations/opencode).
For `opencode-ai`, add this entry under the existing `provider` object:

```json
"ollama": {
  "npm": "@ai-sdk/openai-compatible",
  "name": "Ollama",
  "options": { "baseURL": "http://127.0.0.1:11434/v1" },
  "models": {
    "qwen2.5-coder:7b": { "name": "Qwen2.5 Coder 7B" },
    "qwen3:8b": { "name": "Qwen3 8B" }
  }
}
```

Restart PowerShell after installation to pick up PATH changes.

Open a Windows PowerShell terminal and keep the SSH tunnel running:

```powershell
ssh -N -o ExitOnForwardFailure=yes -L 127.0.0.1:11434:127.0.0.1:11434 -p SSH_PORT -i "$HOME\.ssh\YOUR_KEY" USER@UBUNTU_HOST
```

Replace the placeholders with the server's SSH port, user, host and a Windows
key authorized on Ubuntu. If local port 11434 is already in use, stop the
conflicting listener or choose another local port and update OpenCode's
`baseURL` accordingly. In a second terminal, check the tunnel and start OpenCode:

```powershell
curl.exe http://127.0.0.1:11434/api/tags
opencode --version
opencode
```

Select the model with `/models`. The tunnel protects this connection, but
**does not restrict Ollama's existing LAN listener**. Its API has no
authentication, so keep it on a trusted LAN and restrict access with a firewall.
Model context and tool support depend on the model and Ollama configuration;
see the Ollama guide above for OpenCode's context requirements.
