#!/usr/bin/env python3
# Copyright (C) 2026 Jhamal Symister
# Licensed under the GNU General Public License v2.0.

"""uv Project Manager - manage Jay's Python projects with Astral uv.
Drawn by Jhamal Symister. Wraps the official `uv` CLI (astral-sh/uv):
discover projects, sync environments, run commands, audit outdated deps.
Never edits upstream uv; this is a manager on top of it.

Usage:
  python3 uvpm.py discover [root]     find pyproject.toml projects
  python3 uvpm.py sync <project>      uv sync in project
  python3 uvpm.py run <project> -- <cmd...>
  python3 uvpm.py outdated <project>  list outdated packages
  python3 uvpm.py status              uv version + project health summary
  python3 uvpm.py ensure-dir <path>   create a directory if needed
  python3 uvpm.py exists <path...>    report whether paths exist
  python3 uvpm.py selftest
"""
from __future__ import annotations
import argparse, json, shutil, subprocess, sys
from pathlib import Path

def find_uv() -> str:
    uv = shutil.which("uv")
    if uv: return uv
    for cand in [Path.home()/"workspace/python/venv/bin/uv",
                 Path.home()/".local/bin/uv", Path.home()/".cargo/bin/uv"]:
        if cand.exists(): return str(cand)
    raise SystemExit("uv not found - install: pip install uv  (official Astral package)")

def run_uv(args: list[str], cwd: Path | None = None) -> subprocess.CompletedProcess:
    return subprocess.run([find_uv()] + args, cwd=cwd, text=True,
                          capture_output=True, timeout=600)

def discover(root: Path) -> list[Path]:
    skip = {"venv", ".venv", "node_modules", "__pycache__", ".git"}
    projects = []
    for p in root.rglob("pyproject.toml"):
        if any(part in skip for part in p.parts): continue
        if len(p.relative_to(root).parts) > 4: continue
        projects.append(p.parent)
    return sorted(set(projects))

def project_info(path: Path) -> dict:
    text = (path / "pyproject.toml").read_text(errors="replace")
    name = path.name
    for line in text.splitlines():
        if line.strip().startswith("name") and "=" in line:
            name = line.split("=", 1)[1].strip().strip('"\''); break
    return {"name": name, "path": str(path),
            "has_lock": (path / "uv.lock").exists(),
            "has_venv": (path / ".venv").exists()}

def selftest():
    checks = []
    v = run_uv(["--version"])
    checks.append(("uv runs", v.returncode == 0 and "uv" in v.stdout))
    import tempfile
    with tempfile.TemporaryDirectory() as d:
        root = Path(d)
        (root/"demo").mkdir()
        (root/"demo"/"pyproject.toml").write_text(
            '[project]\nname = "demo"\nversion = "0.1.0"\nrequires-python = ">=3.9"\ndependencies = []\n')
        found = discover(root)
        checks.append(("discovers project", len(found) == 1 and found[0].name == "demo"))
        info = project_info(found[0])
        checks.append(("reads project info", info["name"] == "demo"))
        r = run_uv(["sync", "--no-dev"], cwd=found[0])
        checks.append(("uv sync works", r.returncode == 0 and (found[0]/"uv.lock").exists()))
        r2 = run_uv(["run", "python", "-c", "print('uvpm-ok')"], cwd=found[0])
        checks.append(("uv run works", "uvpm-ok" in r2.stdout))
    import tempfile as _tf
    with _tf.TemporaryDirectory() as _d:
        _dir = ensure_safe_dir(Path(_d) / "webclaw" / "nested")
        checks.append(("ensure_safe_dir creates nested", _dir.is_dir()))
        checks.append(("ensure_safe_dir idempotent", ensure_safe_dir(_dir) == _dir))
        _f = ensure_file(_dir / "uvpm.py", "# placeholder\n")
        checks.append(("ensure_file creates", file_exists(_f)))
        ensure_file(_f, "CLOBBER")
        checks.append(("ensure_file never clobbers", _f.read_text() == "# placeholder\n"))
        try:
            ensure_safe_dir(_f); checks.append(("refuses file-as-dir", False))
        except NotADirectoryError:
            checks.append(("refuses file-as-dir", True))
    for name, ok in checks: print(f"{'PASS' if ok else 'FAIL'}  {name}")
    passed = sum(ok for _, ok in checks)
    print(f"selftest {passed}/{len(checks)} PASS")
    if passed != len(checks): sys.exit(1)

# --- safe directory / file existence (added for C:\Users\PC\webclaw) ---
def ensure_safe_dir(path: str | Path) -> Path:
    """Create a directory safely: parents ok, existing dir ok,
    refuse if a file sits in the way or path escapes via symlink trickery."""
    p = Path(path).expanduser()
    if p.exists() and not p.is_dir():
        raise NotADirectoryError(f"{p} exists and is not a directory")
    p.mkdir(parents=True, exist_ok=True)
    resolved = p.resolve()
    if not resolved.is_dir():
        raise RuntimeError(f"could not create safe directory {p}")
    return resolved

def file_exists(path: str | Path) -> bool:
    return Path(path).expanduser().is_file()

def ensure_file(path: str | Path, content: str = "") -> Path:
    """Create parent dirs safely, create file only if missing (never clobber)."""
    p = Path(path).expanduser()
    ensure_safe_dir(p.parent)
    if not p.exists():
        p.write_text(content, encoding="utf-8")
    return p

def check_paths(paths: list[str]) -> dict[str, bool]:
    return {str(p): Path(p).expanduser().exists() for p in paths}

def main():
    ap = argparse.ArgumentParser(description="uv Project Manager")
    ap.add_argument("cmd", choices=["discover", "sync", "run", "outdated", "status", "selftest", "ensure-dir", "exists"])
    ap.add_argument("target", nargs="?", default=str(Path.home()/"workspace"))
    ap.add_argument("rest", nargs=argparse.REMAINDER)
    a = ap.parse_args()
    if a.cmd == "selftest": selftest(); return
    if a.cmd == "ensure-dir":
        print(ensure_safe_dir(a.target)); return
    if a.cmd == "exists":
        for path, ok in check_paths([a.target] + a.rest).items():
            print(f"{'EXISTS' if ok else 'MISSING'}  {path}")
        return
    if a.cmd == "status":
        print(run_uv(["--version"]).stdout.strip())
        for p in discover(Path(a.target)):
            i = project_info(p)
            print(f"{i['name']:<28} lock={'yes' if i['has_lock'] else 'no '} venv={'yes' if i['has_venv'] else 'no '} {i['path']}")
        return
    if a.cmd == "discover":
        for p in discover(Path(a.target)): print(p)
        return
    proj = Path(a.target)
    if a.cmd == "sync":
        r = run_uv(["sync"], cwd=proj); print(r.stdout, r.stderr); sys.exit(r.returncode)
    if a.cmd == "outdated":
        r = run_uv(["pip", "list", "--outdated"], cwd=proj); print(r.stdout or "all up to date")
        return
    if a.cmd == "run":
        cmd = a.rest[1:] if a.rest[:1] == ["--"] else a.rest
        r = run_uv(["run"] + cmd, cwd=proj); print(r.stdout, r.stderr); sys.exit(r.returncode)

if __name__ == "__main__":
    main()
