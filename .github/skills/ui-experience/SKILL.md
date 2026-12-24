---
name: ui-experience
description: Guidelines for changing the Home Lab Manager web UI (ui/) so it stays friendly, ordered and self-explaining. Use when adding or editing tabs, components, styles, or user-facing messages.
---

# UI experience

Stack: React + Vite, plain CSS in `ui/src/index.css` (imported from `ui/src/main.jsx`;
`App.css` is only a stub - do not rely on it for styles). Backend is `api/server.js`
with Socket.IO events for live output.

## Principles
- **Guided order**: tabs are a numbered flow defined by `TABS` in `App.jsx`
  (1 Prerequisites -> 2 Setup -> 3 Dashboard; Tests and Console are unnumbered helpers).
  New workflow screens must fit this order and use the `step` number.
- **Say what is wrong and how to fix it**: every failure shows a plain-language
  message with a next action (button or hint), never a raw stack trace alone.
- **Safe by default**: risky actions default to dry-run/confirm (`window.confirm`),
  and disabled buttons explain why (e.g. prerequisites not met).
- **Auto-repair when possible**: offer a one-click fix (e.g. install Ansible) and
  re-check automatically afterwards.
- **Live feedback**: long tasks stream to the Console tab via `command:*` events and
  finish with `setup:done`. Keep `CommandConsole` mounted so output isn't lost.
- **Status vocabulary**: ✅ ok, ❌ fail, ⚠️ warn, ⏭️ skipped, ⏳ running; green/red/amber
  using the CSS variables `--success`, `--danger`, `--warning`.
- Keep screens scannable: grouped cards, one summary banner on top, short text.

## Rules
- State-changing actions are POST endpoints only; WebSockets are for display updates.
- Never expose backup or other TrueNAS-mutating playbooks in the UI. The only exception is the
  `mutating` "Configure TrueNAS" setup step (maintenance.yml): dry-run is the default.
- No secrets in the UI, logs or responses.
- Don't hardcode Docker or Ansible commands in components; call the API.

## Validate
```powershell
cd ui; npx vite build      # CSS bundle should be several kB; ~0.1 kB means index.css isn't imported
node --check ..\api\server.js
```
Restart the manager (`start.bat`) to serve the rebuilt `ui/dist`.
