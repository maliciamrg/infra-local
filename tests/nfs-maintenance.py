"""Exercise the actual NFS tasks against a local, disposable midclt stub."""
import json
import os
from pathlib import Path
import subprocess
import tempfile
import unittest

import yaml


ROOT = Path(__file__).resolve().parents[1]
PLAY = yaml.safe_load((ROOT / "ansible/playbooks/maintenance.yml").read_text(encoding="utf-8"))[0]
START = next(i for i, task in enumerate(PLAY["tasks"]) if task["name"] == "Lire les partages NFS existants")
END = next(i for i, task in enumerate(PLAY["tasks"]) if task["name"] == "Résumé de maintenance")

STUB = """#!/usr/bin/env python3
import json, os, sys
p = os.environ['NFS_TEST_STATE']
with open(p) as f: state = json.load(f)
method = sys.argv[2]
args = sys.argv[3:]
if method == 'sharing.nfs.query':
    print(json.dumps(state['shares']))
elif method == 'sharing.nfs.delete':
    state['calls'].append(method)
    state['shares'] = [s for s in state['shares'] if str(s['id']) != args[0]]
elif method == 'sharing.nfs.create':
    state['calls'].append(method)
    state['shares'].append(dict(json.loads(args[0]), id=1))
elif method == 'sharing.nfs.update':
    state['calls'].append(method)
    next(s for s in state['shares'] if str(s['id']) == args[0]).update(json.loads(args[1]))
else:
    raise SystemExit('Unexpected method: ' + method)
with open(p, 'w') as f: json.dump(state, f)
"""


class NfsMaintenanceTest(unittest.TestCase):
    def run_play(self, shares, check=False):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            export = root / "export"
            export.mkdir()
            state = root / "state.json"
            state.write_text(json.dumps({"shares": shares(str(export)), "calls": []}))
            stub = root / "midclt"
            stub.write_text(STUB)
            stub.chmod(0o755)
            playbook = root / "test.yml"
            playbook.write_text(yaml.safe_dump([{
                "hosts": "localhost", "gather_facts": False,
                "vars": {
                    "nfs_maproot_user": "root", "nfs_maproot_group": "wheel",
                    "nfs_shares_to_create": [{"path": str(export), "hosts": ["client"], "ro": False}],
                },
                "tasks": PLAY["tasks"][START:END],
            }], allow_unicode=True))
            env = dict(os.environ, PATH=f"{root}:{os.environ['PATH']}", NFS_TEST_STATE=str(state))
            cmd = ["ansible-playbook", "-i", "localhost,", "-c", "local", str(playbook)]
            if check:
                cmd.append("--check")
            run = subprocess.run(cmd, capture_output=True, text=True, env=env, timeout=90)
            return run, json.loads(state.read_text())

    def existing(self, path, **changes):
        return [dict({"id": 7, "path": path, "hosts": ["client"],
                      "maproot_user": "root", "maproot_group": "wheel"}, **changes)]

    def test_create_and_idempotent_update(self):
        result, state = self.run_play(lambda path: [])
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertEqual(state["calls"], ["sharing.nfs.create"])
        self.assertEqual((state["shares"][0]["maproot_user"], state["shares"][0]["maproot_group"]), ("root", "wheel"))
        result, state = self.run_play(lambda path: self.existing(path))
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertEqual(state["calls"], [])

    def test_update_only_mapping_and_check_mode(self):
        initial = lambda path: self.existing(path, maproot_user=None, maproot_group=None, comment="preserved")
        result, state = self.run_play(initial)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertEqual(state["calls"], ["sharing.nfs.update"])
        self.assertEqual(state["shares"][0]["comment"], "preserved")
        self.assertEqual((state["shares"][0]["maproot_user"], state["shares"][0]["maproot_group"]), ("root", "wheel"))
        result, state = self.run_play(initial, check=True)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertEqual(state["calls"], [])
        self.assertIn("Maproot", result.stdout)

    def test_mapall_conflict_fails_without_changes(self):
        result, state = self.run_play(lambda path: self.existing(path, mapall_user="nobody"))
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("Mapall", result.stdout)
        self.assertEqual(state["calls"], [])

    def test_existing_host_change_recreates_with_mapping(self):
        result, state = self.run_play(lambda path: self.existing(path, hosts=["old-client"]))
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertEqual(state["calls"], ["sharing.nfs.delete", "sharing.nfs.create"])
        self.assertEqual(state["shares"][0]["hosts"], ["client"])
        self.assertEqual((state["shares"][0]["maproot_user"], state["shares"][0]["maproot_group"]), ("root", "wheel"))


if __name__ == "__main__":
    unittest.main()
