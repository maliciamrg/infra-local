---
name: feature-manager-integration
description: Use when adding or extending any repository functionality; integrate it into Home Lab Manager Setup, Tests, and Dashboard.
---

# Feature integration in Home Lab Manager

For every new or extended repository functionality, include all three manager
surfaces as part of the same change:

1. **Setup**: provide an appropriate setup or configuration action, or clear
   operator instructions when automation would be unsafe. Default changing
   actions to dry-run and require confirmation. Identify the target machine.
2. **Tests**: provide a read-only check for the functionality with actionable
   failure messages. State precisely what the check verifies and its limits.
3. **Dashboard**: expose the feature's relevant status, access, or controls,
   with a clear path to its setup and test.

Reuse existing components and API routes where appropriate. Route changes
through the backend; do not hardcode infrastructure commands in React.
State-changing operations use POST endpoints, while WebSocket events only
report progress. Never expose secrets in UI, API responses, logs, or tests.

Follow the `ui-experience` skill and, for managed services, `managed-apps`.
Do not expose TrueNAS backup, maintenance, or other mutating operations in the
UI, and do not weaken existing infrastructure safety rules. Where a requested
action cannot be safely automated, provide read-only status and operator
guidance instead; obtain approval before changing production infrastructure.

Update relevant documentation and add focused automated tests for setup,
dashboard, and test flows, including failure states. Validate with the
smallest applicable backend and UI checks and a frontend build.
