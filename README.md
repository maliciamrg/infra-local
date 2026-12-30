# Home-lab infrastructure

This repository keeps the TrueNAS and Ubuntu automation in one Ansible project
while keeping their host-specific playbooks and tasks separate.

## Repository layout

- `ansible/` contains the shared inventory, playbooks, templates, and required
  Ansible collections.
- `docker/` contains independent Compose projects and example environment
  files. The manager deploys the checked projects in step 2; all are selected
  by default (Frigate included) and are copied from this repository. Apps are
  discovered from the folders; the original `deploy-apps.yml`/`site.yml` stay Frigate-only; see [docker/README.md](docker/README.md).
- Ollama runs as a native systemd service on Ubuntu, installed by
  `ansible/playbooks/install-ollama.yml`.

## Host separation and run order

The shared inventory defines three host groups:

- `truenas`: runs only the TrueNAS backup, maintenance, and audit playbooks.
- `ubuntu`: runs only the Ubuntu install and application-deployment playbooks.
- `3d_printer`: runs only the Klipper, Moonraker, and Mainsail playbook.

The combined `site.yml` runs all six playbooks in this order:

1. TrueNAS backup
2. TrueNAS maintenance
3. TrueNAS audit
4. Ubuntu install
5. Ubuntu application deployment
6. 3D printer setup

Each playbook targets only its corresponding inventory group. The example
uses the same `ubuntu-server` host in `ubuntu` and `3d_printer`, so both sets
of plays run on that machine. If the printer uses a separate machine, define
another host under `3d_printer` instead. TrueNAS remains separate.

## Configure and run

Install Ansible and the collections declared by this project:

```bash
ansible-galaxy collection install -r ansible/requirements.yml
```

Create the local inventory from the example (do this only if
`ansible/inventory/hosts.yml` does not already exist), then edit it with the
correct SSH details for the TrueNAS and Ubuntu hosts (and the printer host if
it is separate):

```bash
cp ansible/inventory/hosts.example.yml ansible/inventory/hosts.yml
```

From the repository root, run the complete workflow:

```bash
ansible-playbook ansible/playbooks/site.yml --ask-vault-pass
```

If the checkout is under `/mnt/c` in WSL, Ansible may ignore the root
`ansible.cfg` because the Windows-mounted directory appears world-writable.
That also prevents Ansible from finding this project's inventory and roles.
For a trusted checkout, explicitly select the config file:

```bash
ANSIBLE_CONFIG="$PWD/ansible.cfg" ansible-playbook ansible/playbooks/site.yml --ask-vault-pass
```

Alternatively, keep the checkout on the WSL Linux filesystem (for example,
under `~/`) so Ansible can safely discover `ansible.cfg` automatically.

The Ubuntu install playbook loads
`ansible/group_vars/ubuntu-server/vault.yml`; Ansible prompts for its Vault
password. Keep local inventory and plaintext credentials out of Git. Use
Ansible Vault for secrets. Update each host's SSH user and address before
running the combined playbook. When migrating the shared machine from the old
`colossus` alias, use `--limit ubuntu-server` or `--limit 3d_printer` instead.

## Operational safety

Review the inventory and the TrueNAS maintenance playbook before running the
full workflow. Maintenance can create datasets and shares and enable or start
SMB/NFS services. The preceding inventory backup and following audit do not
make those changes reversible.

Managed NFS exports map client root to TrueNAS `root:wheel` (Maproot user
`root`, group `wheel`), giving root on an allowed client root-level access
subject to filesystem permissions. Use only trusted clients and review the
export host restrictions. Existing exports with Mapall configured must be
reviewed manually before Maproot can be applied; the playbook will not clear
Mapall. Review the dry-run, then verify the NFS Maproot columns in the
read-only TrueNAS audit report or in the TrueNAS UI. The audit does not test
client access or permissions. The manager's Dashboard and Setup & Tests tab also
provide a read-only mapping check for the configured exports on the single
TrueNAS host in inventory; it does not verify client access, export host
restrictions, or filesystem permissions. Dry-run lists the intended Maproot
values but does not predict every TrueNAS API change. Mapall conflicts are
checked during the NFS stage, after earlier maintenance tasks may have run.

The manager's Dashboard and Setup & Tests tab include read-only checks that `david`
exists on TrueNAS and that each dataset root in `datasets_to_create` has a
trivial POSIX ACL owned by the `david` user and its primary group, which must
be named `david`, with `rwx` for
owner and group and `r-x` for others. This permits other users to read and
traverse the dataset root. The check rejects extended and default ACL entries,
NFSv4 and other ACL types; it does not inspect special mode bits, prove share
access or effective permissions, or inspect existing children. It never creates
users or changes ACLs. If a check fails, review the user, group and dataset
permissions in TrueNAS, then retry.
For an ACL mismatch, the manager shows a quick guide to reviewing the dataset
ACL in the TrueNAS UI. Review existing permissions before saving; do not apply
changes recursively or replace an ACL preset without assessing the impact.
POSIX mask changes can affect other named users and groups.

In Setup, actual runs enforce fresh quality gates on the server for individual
steps as well as Run all: TrueNAS user, dataset ACL and NFS mapping checks
before Ubuntu installation; those checks plus Ubuntu mounts before Ollama;
and those checks plus Ollama connectivity before deployment and printer setup.
Run all executes setup steps only; start the Playwright suite separately under
Test actions. Dry-runs report failed gates but continue; they do not prove a
real run will pass. Use the independent quality gate button immediately before
each setup action to inspect every check and any failed datasets before running
the action. Results are snapshots, not permission to skip the fresh server-side
gate. The mounts check can trigger automounts. The separate Playwright button
does not enforce the advisory gate shown before it.

The Ubuntu deployment playbook copies the Compose files to the Ubuntu host and
seeds `/srv/frigate/config/config.yml` from its example without replacing a
local config. Frigate is configured for the four listed cameras, with NVIDIA
GPU decoding and TensorRT-backed detection for an RTX 4060. Detection requires
a compatible ONNX model at `/srv/frigate/config/model_cache/yolo.onnx`; install
NVIDIA drivers and the NVIDIA Container Toolkit on Ubuntu first. Follow the
[Frigate ONNX detector guide](https://docs.frigate.video/configuration/object_detectors/#onnx)
to prepare a compatible model.

The Ubuntu install playbook can install the recommended NVIDIA driver and
NVIDIA Container Toolkit and configure Docker's NVIDIA runtime. Enable it
explicitly during the Ubuntu setup if it is not already configured:

```bash
ansible-playbook ansible/playbooks/install.yml --limit ubuntu --ask-vault-pass -e install_nvidia_container_toolkit=true
```

This runs the Ubuntu install playbook, including its existing package and
network-share setup. Docker is restarted if its NVIDIA runtime configuration
changes. The playbook does not reboot the host; reboot Ubuntu manually if the
new driver is not active after installation.

Add the four cameras' usernames and passwords to
`ansible/group_vars/ubuntu-server/vault.yml` using
`ansible-vault edit`. The required variable names and structure are shown in
`ansible/group_vars/ubuntu-server/frigate.vault.example.yml`; URL-encode
RTSP-reserved characters in each value. The deployment playbook renders the
remote `.env` with restrictive permissions from Vault, seeds the Frigate
configuration without overwriting an existing local config, builds the
pinned YOLOv9-tiny 320x320 ONNX model on first deployment, and starts Frigate.
The model build needs internet access and several gigabytes of free disk space.
The tracked `.env.example` is only a variable reference and contains no real
credentials.

```bash
ANSIBLE_CONFIG="$PWD/ansible.cfg" ansible-playbook ansible/playbooks/deploy-apps.yml --limit ubuntu --ask-vault-pass
```

The playbook expects Docker, NVIDIA drivers, and the NVIDIA Container Toolkit
to already be installed on Ubuntu. The optional `rebuild_frigate_model` extra
variable can be set to `true` to regenerate the model:

```bash
ANSIBLE_CONFIG="$PWD/ansible.cfg" ansible-playbook ansible/playbooks/deploy-apps.yml --limit ubuntu --ask-vault-pass -e rebuild_frigate_model=true
```

The camera URLs in the config use RTSP, not the cameras' HTTPS administration
pages. Verify RTSP is enabled and test the stream paths for each camera; paths
can vary by camera firmware or settings. The initial recording policy retains
motion recordings for seven days. Review it and each application's
`.env.example` and Compose configuration before deploying. Keep application
data under `/srv` as configured, and keep Paperless PostgreSQL data off
SMB/CIFS storage.

If neither config exists, the printer playbook creates an incomplete starter
`printer.cfg` using `printer_serial` from
`ansible/group_vars/3d_printer.yml`; it does not guess the printer's hardware
settings. Fill in and verify the exact machine configuration at
`/home/klipper/printer_data/config/printer.cfg`. An existing file is preserved;
if a legacy config exists at
`/root/printer_data/config/printer.cfg`, the playbook copies it to the new
location. Set `printer_config_approved: true` in
`ansible/group_vars/3d_printer.yml` only after verifying the file for this
printer. The default is false, so Klipper and Moonraker remain stopped and
disabled until the config is approved and the playbook is rerun. Moonraker
listens on localhost only and is reached through the Mainsail Nginx proxy.
Restrict web access to the trusted LAN using the host/network firewall; do not
expose the interface to the internet.
