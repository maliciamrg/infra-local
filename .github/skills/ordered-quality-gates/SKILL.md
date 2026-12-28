---
name: ordered-quality-gates
description: Add, change, or debug Home Lab Manager's ordered setup actions and independent quality-gate checks, including gate failures and the combined console.
---

# Ordered setup and quality gates

Use this skill when changing the Setup & Tests workflow or the checks that
protect setup actions. Also follow `feature-manager-integration` and
`ui-experience` when applicable.

## Operator workflow

- Keep setup actions and their independent quality-gate buttons in a single
  vertical sequence, with each gate immediately before the action it checks.
  The console stays alongside the actions, or below them on narrow screens.
- Preserve the infrastructure order: TrueNAS configuration, Ubuntu install,
  Ollama install, application deployment, then 3D printer setup. Place optional
  Windows Continue setup and its gate separately before the final test-suite
  action. Keep the separately invoked Playwright suite at the end of the
  ordered actions.
- A gate button runs checks only; it must never start setup or another test
  suite. Setup actions remain separate, default to dry-run and require
  confirmation. Run all setup steps does not launch the Playwright suite.
- Explain what each gate checks and its limits. Show each check's result,
  actionable recovery guidance and relevant failed items, such as dataset names
  and ACL failure reasons, both in the workspace and in console feedback.

## Implementation and safety

- `api/setup-gates.js` defines `GATES_BY_STEP` and `evaluateGates`;
  `api/server.js` defines setup step labels, `gateLabel`, and `gateChecks`.
  Keep the UI and backend driven by these shared definitions rather than
  duplicating enforcement rules in React.
- `GET /api/setup/gates/:id` runs the same checks as setup in diagnostic mode,
  collecting all results. The results are snapshots, not authorization:
  server-side setup must freshly enforce its gates, including for direct API
  requests and run-all. Preserve dry-run warnings and existing fail-closed
  behavior.
- The standalone Playwright suite does not enforce its advisory gate; say so
  in the UI. Do not silently combine it with setup or alter existing
  infrastructure safety gates.
- Checks must be read-only; the Ubuntu mounts check may trigger automounts,
  which must be disclosed. Do not automatically modify TrueNAS datasets,
  ACLs, shares or services to repair failures. Explain how to review the
  issue instead, and never expose secrets in responses or logs.
- `ui/src/components/Setup.jsx` places gate and setup cards;
  `QualityGate.jsx` displays results; `TestRunner.jsx` runs the independent
  suite; `App.jsx` keeps the console mounted. Preserve individual diagnostic
  checks and the Dashboard path to setup.

## Validation

Add focused coverage for action order, each gate's mapping, independent
execution, diagnostic failures and recovery, failed item details, and fresh
server-side enforcement. Mock infrastructure requests in UI tests; never run
mutating playbooks as validation. Update the manager documentation when the
workflow or check behavior changes.

Use the narrowest applicable checks, for example:

```powershell
node --check api\server.js
node --test tests\setup-gates.node.js tests\truenas-acl-check.node.js
cd ui; npx vite build
```
