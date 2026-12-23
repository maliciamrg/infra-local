#!/usr/bin/env bash
# Read-only validation of the Ansible setup. Run from anywhere (Linux/WSL).
# Needs ANSIBLE_VAULT_PASSWORD_FILE or --ask-vault-pass equivalents only for
# playbooks that read vaulted vars; syntax checks below run without them.
set -u
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"
# Explicit ANSIBLE_CONFIG is required on /mnt/c (WSL), where ansible.cfg in a
# world-writable directory is otherwise ignored.
export ANSIBLE_CONFIG="$ROOT/ansible.cfg"

rc=0
ansible --version | head -3
echo "== inventory"; ansible-inventory --graph || rc=1
echo "== hosts";     ansible all --list-hosts || rc=1
echo "== collections"
ansible-galaxy collection list 2>/dev/null | grep -E 'ansible.posix|community.docker|community.general' || rc=1
echo "== ping (read-only)"; ansible all -m ping || rc=1
echo "== syntax"
for f in ansible/playbooks/*.yml; do
  if ansible-playbook "$f" --syntax-check >/dev/null 2>&1; then
    echo "OK   $f"
  else
    echo "FAIL $f"; ansible-playbook "$f" --syntax-check 2>&1 | tail -5; rc=1
  fi
done
exit $rc
