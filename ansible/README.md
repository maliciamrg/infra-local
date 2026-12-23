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
by the Node.js installer.

Alternatively, in the manager open **Setup** and use **Install OpenCode on this
Windows PC**. The Ollama dashboard card links to Setup. Start with the dry run,
then disable dry-run and confirm to install on the Windows machine running the
manager (which may be different from the device displaying the dashboard).
The manager uses `UBUNTU_HOST` from its environment for the Ollama address.

For a manual run from the repository root in WSL, replace the example address
with the Ubuntu server's LAN address or DNS name:
```bash
ansible-playbook ansible/playbooks/install-opencode-windows.yml --check -e opencode_ollama_host=ubuntu.example
ansible-playbook ansible/playbooks/install-opencode-windows.yml -e opencode_ollama_host=ubuntu.example
```

The playbook installs Node.js LTS if missing, installs `opencode-ai` globally
with npm if missing, and creates `~/.config/opencode/opencode.json` for the
Windows user. It registers `qwen2.5-coder:7b` and `qwen3:8b` explicitly: they
must already be pulled on the Ubuntu server. When it finds the earlier
playbook-generated localhost provider, it changes only its endpoint and saves a
backup beside the configuration. It does not replace other existing
OpenCode JSON or JSONC configurations; if one exists, add the provider manually
using the [Ollama OpenCode guide](https://docs.ollama.com/integrations/opencode).
For `opencode-ai`, add this entry under the existing `provider` object:

```json
"ollama": {
  "npm": "@ai-sdk/openai-compatible",
  "name": "Ollama",
  "options": { "baseURL": "http://ubuntu.example:11434/v1" },
  "models": {
    "qwen2.5-coder:7b": { "name": "Qwen2.5 Coder 7B" },
    "qwen3:8b": { "name": "Qwen3 8B" }
  }
}
```

Replace `ubuntu.example` with the server address. Restart PowerShell after
installation to pick up PATH changes. From Windows, verify direct connectivity
and start OpenCode:

```powershell
curl.exe http://ubuntu.example:11434/api/tags
opencode --version
opencode
```

The Ollama dashboard card's **Check OpenCode connection** checks the server
configured by `UBUNTU_HOST` from the manager machine. A successful response does
not verify OpenCode's settings or connectivity from a different computer.

Select the model with `/models`. This direct HTTP connection is **unencrypted
and unauthenticated**. Keep it on a trusted LAN, restrict port 11434 to trusted
devices with a firewall, and never expose it to the Internet.
Model context and tool support depend on the model and Ollama configuration;
see the Ollama guide above for OpenCode's context requirements.
