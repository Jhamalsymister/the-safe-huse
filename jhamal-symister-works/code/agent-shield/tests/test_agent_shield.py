# Copyright (C) 2026 Jhamal Eric Micheal Symister
# Licensed under the GNU General Public License v2.0 — see LICENSE.txt in the works collection root.

import sys; sys.path.insert(0, "..")
from agent_shield.rules import plan, linux_ufw_rules, windows_rules, macos_pf_rules, BLOCK_PORTS
from agent_shield.audit import REMOTE_PORTS

def test_block_ports_cover_remote_access():
    for p in (22, 3389, 5900, 5938, 7070):
        assert p in BLOCK_PORTS and p in REMOTE_PORTS

def test_ufw_rules_block_and_allow():
    rules = linux_ufw_rules(["192.168.1.50"])
    assert any("allow from 192.168.1.50" in r for r in rules)
    assert any("deny 3389/tcp" in r for r in rules)
    assert any("default deny incoming" in r for r in rules)

def test_windows_rules():
    rules = windows_rules(["127.0.0.1"])
    assert any("localport=22" in r for r in rules)

def test_macos_rules():
    rules = macos_pf_rules(["127.0.0.1"])
    assert any("block drop" in r for r in rules)

def test_plan_has_rules():
    p = plan(["127.0.0.1"])
    assert p["rules"]

if __name__ == "__main__":
    for name, fn in sorted(globals().items()):
        if name.startswith("test_"):
            fn(); print("PASS", name)
    print("all tests passed")
