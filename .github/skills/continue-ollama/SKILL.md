---
name: continue-ollama
description: Add, change, or debug Home Lab Manager's Windows Continue integration with the Ubuntu Ollama API, including setup, connection checks, and dashboard or Tests UI.
---

# Continue and Ollama integration

- Ollama is the native Ubuntu systemd service on port 11434, not the Docker project. Its Ansible setup is `ansible/playbooks/install-ollama.yml`.
- `ansible/playbooks/configure-continue-windows.yml` runs locally from WSL on the Windows manager PC and creates the user's Continue config only when absent. Never overwrite a different existing config or log its contents.
- `api/server.js` whitelists `continue-windows`, supplies `UBUNTU_HOST` as `continue_ollama_host`, and streams setup output. Preserve dry-run, confirmation, WSL checks, and localhost targeting.
- `api/ollama-local-check.js` checks `/api/tags` directly from the manager. `/api/ollama/continue-check` checks for the default `qwen3:8b`; `ui/src/components/ContinueCheck.jsx` is shared by Dashboard and Tests.
- A successful check does not verify Continue configuration, generation, tool calling, or connectivity from a different PC. Do not claim otherwise; install the IntelliJ plugin separately.
- Direct Ollama HTTP is unauthenticated and unencrypted. Do not expose it to the Internet or automatically change firewall rules. Review broader IPv4 and IPv6 access.
- Keep `ansible/README.md` and `MANAGER.md` aligned. Validate with `node --test tests/ollama-local-check.node.js`, `node --check api/server.js`, `npm run ui:build`, and focused Playwright tests in `tests/e2e.spec.js`.
