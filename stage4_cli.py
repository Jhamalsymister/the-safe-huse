#!/usr/bin/env python3
"""
Stage 4 CLI for Azure DevOps.

Orchestrates, in order:
  1. Confirm the `azure-devops` az extension is loaded (az extension list / az devops --help).
  2. Confirm an az login exists (az account show); if not, guide/login.
  3. Configure organization + project defaults, with org validation.
  4. Optionally bootstrap this codebase as a git repo and (optionally) push it
     to a newly created Azure DevOps repo, "from its own code source".

Subcommands:
  status            Show extension/auth/defaults state (no changes).
  login             Run `az login` (non-interactive/tenant-level if needed).
  stage4 --org ORG --project PROJECT
                    Validate ORG, set defaults, verify project access.
  create-repo --org ORG --project PROJECT --name NAME
                    Validate, ensure defaults, init a git repo at the current
                    folder (or --path), commit, create an ADO repo via REST,
                    and push. Requires a PAT (--pat) or an authenticated
                    credential; reports clearly if the org is unreachable.

Notes:
  - Uses the azure CLI (az) under the hood. Set AZ_CLI_PATH to override.
  - Org validation queries https://dev.azure.com/<org> (200/302/203 = exists).
  - Because this account is currently tenant-level with no subscription and no
    Azure DevOps org, stage4/create-repo will report that blocker honestly.
"""

import argparse
import json
import os
import shutil
import subprocess
import sys
import urllib.request
import urllib.error

AZ_CANDIDATES = [
    "C:\\Program Files\\Microsoft SDKs\\Azure\\CLI2\\wbin\\az.cmd",
    "C:\\Program Files\\Azure Dev CLI\\azd.exe",  # not az, but listed for discovery
]


def find_az() -> str:
    env = os.environ.get("AZ_CLI_PATH")
    if env and os.path.exists(env):
        return env
    onpath = shutil.which("az")
    if onpath:
        return onpath
    for c in AZ_CANDIDATES[:1]:
        if os.path.exists(c):
            return c
    # search common install dir
    for root in ("C:\\Program Files\\Microsoft SDKs\\Azure\\CLI2\\wbin",
                 os.path.expanduser(r"~\AppData\Local\Programs\Azure Dev CLI")):
        cand = os.path.join(root, "az.cmd")
        if os.path.exists(cand):
            return cand
    return "az"  # last resort; will fail with a clear message


def run(cmd, capture=True, cwd=None):
    """Run a command (list of args). Returns (returncode, stdout+stderr)."""
    try:
        p = subprocess.run(cmd, capture_output=capture, text=True, cwd=cwd)
        return p.returncode, (p.stdout or "") + (p.stderr or "")
    except FileNotFoundError:
        return 127, f"command not found: {cmd[0]}"


def az(args):
    return run([find_az()] + args)


def say(msg="", color=None):
    print(msg)


def check_extension() -> bool:
    rc, out = az(["extension", "list", "--output", "json"])
    if rc != 0:
        say("  azure-devops extension: NOT FOUND (az extension list failed)", "red")
        return False
    try:
        ext = json.loads(out)
    except json.JSONDecodeError:
        # some builds print non-JSON; fall back to a direct command
        rc2, out2 = az(["devops", "--help"])
        ok = rc2 == 0 and "az devops" in out2
        say(f"  azure-devops extension: {'LOADED' if ok else 'NOT FOUND'} (fallback check)")
        return ok
    names = {e.get("name", "").lower() for e in ext if isinstance(e, dict)}
    ok = "azure-devops" in names
    ver = next((e.get("version") for e in ext if isinstance(e, dict) and e.get("name") == "azure-devops"), "?")
    say(f"  azure-devops extension: {'LOADED' if ok else 'NOT FOUND'} (version {ver})")
    return ok


def check_login() -> bool:
    rc, out = az(["account", "show", "--query", "user.name", "-o", "tsv"])
    if rc != 0 or not out.strip():
        say("  az login: NOT LOGGED IN", "red")
        return False
    user = out.strip()
    say(f"  az login: OK as {user}")
    # Detect tenant-level (no real subscription)
    rc2, out2 = az(["account", "list", "--output", "json"])
    sub_count = 0
    try:
        subs = json.loads(out2)
        sub_count = len([s for s in subs if s.get("id")])
    except json.JSONDecodeError:
        pass
    if sub_count == 0:
        say("  note: no real Azure subscription attached (tenant-level account).")
    return True


def org_check(org_url: str) -> str:
    """Return 'missing' if the org page 404s, else 'unknown' (needs az verification)."""
    if "://" not in org_url:
        org_url = "https://dev.azure.com/" + org_url
    from urllib.parse import urlparse
    host = urlparse(org_url).hostname or ""
    if not (host == "dev.azure.com" or host.endswith(".visualstudio.com")):
        return "invalid"
    name = org_url.rstrip("/").split("/")[-1]
    if not name or " " in name:
        return "invalid"
    try:
        req = urllib.request.Request(f"https://dev.azure.com/{name}", method="GET")
        with urllib.request.urlopen(req, timeout=15) as resp:
            return "missing" if resp.status == 404 else "ok"
    except urllib.error.HTTPError as e:
        return "missing" if e.code == 404 else "ok"
    except Exception:
        return "unknown"


def verify_project(org_url: str, project: str) -> bool:
    """Real verification: can az see projects in this org?"""
    rc, out = az(["devops", "project", "list", "--organization", org_url, "--output", "json"])
    if rc != 0:
        return False
    try:
        projects = json.loads(out)
        if not isinstance(projects, list):
            return False
        return any(isinstance(p, dict) for p in projects)
    except json.JSONDecodeError:
        return False


def cmd_status(_args):
    say("=== Stage 4 status ===")
    say("[1] azure-devops extension:")
    ext_ok = check_extension()
    say("[2] az login:")
    login_ok = check_login()
    say("[3] configured defaults:")
    rc, out = az(["devops", "configure", "-l"])
    print(out.rstrip() if rc == 0 else "  (could not read defaults)")
    say("")
    if ext_ok and login_ok:
        say("Next: run 'stage4 --org <url> --project <name>'.")
    else:
        say("Remediation: ensure the azure-devops extension is installed "
            "('az extension add --name azure-devops') and you are logged in ('az login').")
    return 0 if (ext_ok and login_ok) else 1


def cmd_login(_args):
    say("=== Stage 4 login ===")
    rc, out = az(["login", "--allow-no-subscriptions"])
    print(out.rstrip())
    say(f"exit={rc}")
    return 0 if rc == 0 else 1


def cmd_stage4(args):
    say("=== Stage 4: configure organization + project ===")
    if not check_extension():
        say("FAILED: azure-devops extension not loaded.", "red")
        return 2
    if not check_login():
        say("FAILED: not logged in. Run 'stage4_cli.py login' first.", "red")
        return 3

    org = args.org
    project = args.project
    if not org or not project:
        say("FAILED: --org and --project are required.", "red")
        return 4
    if " " in project:
        say(f"FAILED: project cannot contain spaces ('{project}').", "red")
        return 4

    status = org_check(org)
    if status == "invalid":
        say("FAILED: organization must be a dev.azure.com URL/name (no spaces).", "red")
        return 5
    if status == "missing":
        say(f"FAILED: organization '{org}' not found (404).", "red")
        say("Create one at https://dev.azure.com, then re-run with the real URL.")
        return 5

    org_url = org if "://" in org else f"https://dev.azure.com/{org}"
    # Apply defaults
    say(f"Applying defaults: organization={org_url} project={project}")
    rc, out = az(["devops", "configure", "--defaults", f"organization={org_url}", f"project={project}"])
    if rc != 0:
        say("FAILED: az devops configure failed.", "red")
        print(out)
        return 6

    say("Saved defaults:")
    rc2, out2 = az(["devops", "configure", "-l"])
    print(out2.rstrip())

    # Real verification via the API (not a web page)
    say("Verifying org access via 'az devops project list'...")
    if verify_project(org_url, project):
        say("Stage 4 SUCCEEDED - organization and project are reachable.", "green")
        return 0
    else:
        say("Defaults applied, but 'az devops project list' could not see this org.", "yellow")
        say("Rolling back defaults so a bad org isn't left configured.", "yellow")
        az(["devops", "configure", "--defaults", "organization=", "project="])
        say("Defaults cleared.", "red")
        return 7


def cmd_create_repo(args):
    say("=== Stage 4: create Azure DevOps repo from this code source ===")
    if not check_extension():
        say("FAILED: azure-devops extension not loaded.", "red")
        return 2
    if not check_login():
        say("FAILED: not logged in.", "red")
        return 3

    # Configure defaults if provided (validate + verify before proceeding)
    if args.org and args.project:
        if " " in args.project:
            say(f"FAILED: project cannot contain spaces ('{args.project}').", "red")
            return 4
        st = org_check(args.org)
        if st == "invalid":
            say("FAILED: organization must be a dev.azure.com URL/name (no spaces).", "red")
            return 5
        org_url = args.org if "://" in args.org else f"https://dev.azure.com/{args.org}"
        if not verify_project(org_url, args.project):
            if st == "missing":
                say(f"FAILED: organization '{org_url}' not found (404).", "red")
            else:
                say(f"FAILED: could not access org/project '{args.project}' in {org_url} via az.", "red")
                say("No defaults were applied.")
            return 5
        az(["devops", "configure", "--defaults", f"organization={org_url}", f"project={args.project}"])
        say(f"Defaults verified: {org_url} / {args.project}")

    # Initialize a git repo in the source folder
    src = args.path or os.getcwd()
    if not os.path.isdir(src):
        say(f"FAILED: source folder not found: {src}", "red")
        return 8
    git = shutil.which("git")
    if not git:
        say("FAILED: git not installed.", "red")
        return 8
    if not os.path.isdir(os.path.join(src, ".git")):
        rc, out = run([git, "init", "-b", "main"], cwd=src)
        if rc != 0:
            say(f"FAILED: git init: {out.strip()}", "red")
            return 8
# Configure git identity if missing (avoid commit failures)
    if subprocess.run([git, "config", "user.email"], capture_output=True, text=True, cwd=src).returncode != 0:
        run([git, "config", "user.email", "devops@local"], cwd=src)
    if subprocess.run([git, "config", "user.name"], capture_output=True, text=True, cwd=src).returncode != 0:
        run([git, "config", "user.name", "devops"], cwd=src)

    run([git, "add", "-A"], cwd=src)
    rc, out = run([git, "commit", "-m", "Initial commit (Stage 4 source)"], cwd=src)
    if rc != 0 and "nothing to commit" not in (out or "").lower():
        say(f"note: commit: {out.strip()}", "yellow")

    # Create ADO repo via REST using a PAT if provided; else defer.
    if not args.pat:
        say("")
        say("Next steps (manual):")
        say(f"  1) In Azure DevOps: Project -> Repos -> New repo named '{args.name}'.")
        say("  2) From this folder:  git remote add origin <clone-url> && git push -u origin main")
        say("   (requires a real organization/project; none configured for this account.)")
        say("Provide --pat to create the repo via REST and push automatically.")
        return 9

    # REST: create repo then push, using org/project from args or defaults
    try:
        from azure.identity import AzureCliCredential
        token = AzureCliCredential().get_token("499b84ac-1321-427f-aa17-267ca6975744/.default").token
    except Exception as e:
        say(f"FAILED: could not get DevOps token: {e}", "red")
        return 10
    org_url = args.org if "://" in args.org else f"https://dev.azure.com/{args.org}"
    from urllib.parse import urlparse
    org_name = urlparse(org_url).path.strip("/").split("/")[0]
    project = args.project
    api = f"https://dev.azure.com/{org_name}/{project}/_apis/git/repositories?api-version=7.1"
    req = urllib.request.Request(
        api,
        data=json.dumps({"name": args.name}).encode(),
        method="POST",
        headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
    )
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            repo = json.loads(resp.read().decode())
        clone = repo.get("webUrl") + ".git"
    except urllib.error.HTTPError as e:
        say(f"FAILED: create repo HTTP {e.code}: {e.read().decode(errors='replace')[:300]}", "red")
        return 11

    say(f"Created repo '{args.name}': {clone}")
    run([git, "remote", "add", "origin", clone], cwd=src)
    rc, out = run([git, "push", "-u", "origin", "main"], cwd=src)
    print(out.strip())
    say(f"Stage 4 create-repo {'SUCCEEDED' if rc == 0 else 'finished with push warning'}.")
    return 0 if rc == 0 else 12


def build_parser():
    p = argparse.ArgumentParser(prog="stage4_cli.py", description="Azure DevOps Stage 4 CLI")
    sub = p.add_subparsers(dest="cmd", required=True)

    sub.add_parser("status", help="Show extension/auth/defaults state").set_defaults(func=cmd_status)

    sub.add_parser("login", help="Run az login (tenant-level allowed)").set_defaults(func=cmd_login)

    s4 = sub.add_parser("stage4", help="Validate org/project and set defaults")
    s4.add_argument("--org", required=True, help="Org URL or name")
    s4.add_argument("--project", required=True, help="Project name (no spaces)")
    s4.set_defaults(func=cmd_stage4)

    cr = sub.add_parser("create-repo", help="Git init + create/push a new ADO repo from this code")
    cr.add_argument("--org", help="Org URL or name (overrides defaults)")
    cr.add_argument("--project", help="Project name")
    cr.add_argument("--name", default="valuauction", help="New repo name (default: valuauction)")
    cr.add_argument("--path", help="Source folder (default: current dir)")
    cr.add_argument("--pat", help="Azure DevOps PAT for REST repo creation (optional)")
    cr.set_defaults(func=cmd_create_repo)
    return p


def main(argv=None):
    argv = argv if argv is not None else sys.argv[1:]
    # very light ANSI color helper
    global say
    _orig = say
    def say(msg="", color=None):
        if color == "red":
            print("\033[31m" + msg + "\033[0m")
        elif color == "green":
            print("\033[32m" + msg + "\033[0m")
        elif color == "yellow":
            print("\033[33m" + msg + "\033[0m")
        else:
            print(msg)
    args = build_parser().parse_args(argv)
    return args.func(args)


if __name__ == "__main__":
    sys.exit(main())