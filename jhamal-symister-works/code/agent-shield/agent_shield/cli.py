# Copyright (C) 2026 Jhamal Eric Micheal Symister
# Licensed under the GNU General Public License v2.0 — see LICENSE.txt in the works collection root.

"""Agent Shield CLI: audit | plan | apply | monitor | harden

Defensive only: every command acts on the machine it runs on.
"""
import argparse, platform, subprocess, sys
from .audit import audit, format_audit
from .rules import plan, format_plan
from .monitor import watch

HARDENING = {
    "Linux": [
        "# SSH: key-only, no root login (edit /etc/ssh/sshd_config, then restart sshd)",
        "sudo sed -i 's/^#\\?PasswordAuthentication.*/PasswordAuthentication no/' /etc/ssh/sshd_config",
        "sudo sed -i 's/^#\\?PermitRootLogin.*/PermitRootLogin no/' /etc/ssh/sshd_config",
        "# Disable remote services you do not use, e.g.:",
        "sudo systemctl disable --now telnet.socket 2>/dev/null || true",
        "# Keep the OS patched:",
        "sudo apt update && sudo apt upgrade -y   # Debian/Ubuntu",
    ],
    "Windows": [
        "# Disable RDP if you do not use it (admin PowerShell):",
        "Set-ItemProperty -Path 'HKLM:\\System\\CurrentControlSet\\Control\\Terminal Server' -Name fDenyTSConnections -Value 1",
        "# Require Network Level Authentication if RDP stays on:",
        "Set-ItemProperty -Path 'HKLM:\\System\\CurrentControlSet\\Control\\Terminal Server\\WinStations\\RDP-Tcp' -Name UserAuthentication -Value 1",
        "# Turn off Remote Assistance:",
        "Set-ItemProperty -Path 'HKLM:\\System\\CurrentControlSet\\Control\\Remote Assistance' -Name fAllowToGetHelp -Value 0",
    ],
    "Darwin": [
        "# Turn off Remote Login (SSH) and Remote Management if unused:",
        "sudo systemsetup -setremotelogin off",
        "sudo /System/Library/CoreServices/RemoteManagement/ARDAgent.app/Contents/Resources/kickstart -deactivate -stop",
        "# Enable the firewall and stealth mode:",
        "sudo /usr/libexec/ApplicationFirewall/socketfilterfw --setglobalstate on",
        "sudo /usr/libexec/ApplicationFirewall/socketfilterfw --setstealthmode on",
    ],
}

def cmd_audit(_):
    print(format_audit(audit()))

def cmd_plan(args):
    print(format_plan(plan(args.allow)))

def cmd_apply(args):
    p = plan(args.allow)
    print(format_plan(p))
    print()
    print("This installs firewall rules on THIS machine only and needs admin rights.")
    ans = input("Type APPLY to install these rules now: ").strip()
    if ans != "APPLY":
        print("Cancelled. Nothing was changed.")
        return
    for rule in p["rules"]:
        if rule.startswith("#"):
            print("  (manual step)", rule)
            continue
        print(">", rule)
        r = subprocess.run(rule, shell=True, capture_output=True, text=True)
        out = (r.stdout or r.stderr or "").strip()
        if out: print(" ", out[:200])
        if r.returncode != 0:
            print("  rule failed (are you running as admin/sudo?) — stopping.")
            return
    print("Done. Verify with: agent-shield audit")

def cmd_monitor(args):
    watch(args.allow, interval=args.interval, block=args.block)

def cmd_harden(_):
    system = platform.system()
    print(f"Agent Shield hardening checklist — {system}")
    print("(review each line; run only what fits your setup)\n")
    for line in HARDENING.get(system, ["No checklist for this platform."]):
        print(" ", line)

def main(argv=None):
    ap = argparse.ArgumentParser(prog="agent-shield",
        description="Block unauthorized remote agents from THIS machine. Defensive, own-device only.")
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("audit", help="read-only exposure report for this machine")
    p = sub.add_parser("plan", help="show exact block rules (dry-run)")
    p.add_argument("--allow", nargs="*", default=["127.0.0.1"],
                   help="IPs allowed to connect (default: loopback only)")
    a = sub.add_parser("apply", help="install the block rules on this machine (asks first)")
    a.add_argument("--allow", nargs="*", default=["127.0.0.1"])
    m = sub.add_parser("monitor", help="watch for non-allowlisted remote connections")
    m.add_argument("--allow", nargs="*", default=["127.0.0.1"])
    m.add_argument("--interval", type=int, default=10)
    m.add_argument("--block", action="store_true", help="auto-block offending source IPs")
    sub.add_parser("harden", help="print OS hardening checklist")
    args = ap.parse_args(argv)
    {"audit": cmd_audit, "plan": cmd_plan, "apply": cmd_apply,
     "monitor": cmd_monitor, "harden": cmd_harden}[args.cmd](args)

if __name__ == "__main__":
    main()
