#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname -- "${BASH_SOURCE[0]}")"
export ANSIBLE_CONFIG="$PWD/ansible.cfg"

exec ansible-playbook ansible/playbooks/deploy-apps.yml --limit ubuntu --ask-vault-pass "$@"
