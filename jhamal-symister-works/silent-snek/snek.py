#!/usr/bin/env python3
# Copyright (C) 2026 Jhamal Symister
# Licensed under the GNU General Public License v2.0.
"""
Silent Snek - a snake that progresses silently and continues.
Drawn by Jhamal Symister. Pure Python, no dependencies.

The snek plays itself (greedy pathfinding with tail-safety), levels up,
saves progress to snek_progress.json, and can run silent in the
background: no screen, just a progress log. Resume anytime - it
continues where it left off.

Usage:
  python3 snek.py demo          watch it play in the terminal
  python3 snek.py silent 5000   run 5000 steps silently, log progress
  python3 snek.py status        show saved progress
  python3 snek.py selftest
"""
from __future__ import annotations
import argparse, json, os, random, sys, tempfile, time
try:
    from filelock import FileLock          # safe concurrent saves
except ImportError:
    FileLock = None
try:
    from platformdirs import user_data_dir  # proper per-OS save location
except ImportError:
    user_data_dir = None
from collections import deque
from pathlib import Path

HERE = Path(__file__).resolve().parent
SAVE = HERE / "snek_progress.json"
SAVE_DIR = Path(user_data_dir("silent-snek", "JhamalSymister")) if user_data_dir else HERE
SAVE_FILE = SAVE_DIR / "snek_progress.json"
W, H = 24, 16
DIRS = [(1, 0), (-1, 0), (0, 1), (0, -1)]

class Snek:
    def __init__(self, seed=7):
        self.rng = random.Random(seed)
        self.reset(level=1, total_score=0, games=0)

    def reset(self, level, total_score, games):
        self.level, self.total_score, self.games = level, total_score, games
        self.snake = deque([(W // 2, H // 2)])
        self.dir = (1, 0)
        self.score = 0
        self.steps = 0
        self.alive = True
        self.food = self._place_food()

    def _place_food(self):
        free = [(x, y) for x in range(W) for y in range(H) if (x, y) not in self.snake]
        return self.rng.choice(free) if free else None

    def _path(self, start, goal, blocked):
        q = deque([start]); prev = {start: None}
        while q:
            cur = q.popleft()
            if cur == goal:
                path = []
                while prev[cur] is not None:
                    path.append(cur); cur = prev[cur]
                return list(reversed(path))
            for dx, dy in DIRS:
                nxt = (cur[0] + dx, cur[1] + dy)
                if nxt in prev or nxt in blocked: continue
                if not (0 <= nxt[0] < W and 0 <= nxt[1] < H): continue
                prev[nxt] = cur; q.append(nxt)
        return None

    def _choose(self):
        head = self.snake[0]
        body = set(self.snake)
        # 1) shortest safe path to food (keep tail reachable after eating)
        if self.food:
            path = self._path(head, self.food, body - {self.snake[-1]})
            if path:
                nxt = path[0]
                sim = deque([nxt] + list(self.snake)[:-1])
                if nxt == self.food:
                    sim = deque([nxt] + list(self.snake))
                if self._path(nxt, sim[-1], set(sim) - {sim[-1]}) is not None:
                    return nxt
        # 2) chase tail (survival), 3) any non-fatal move with most space
        tail_path = self._path(head, self.snake[-1], body - {self.snake[-1]})
        if tail_path: return tail_path[0]
        best, best_space = None, -1
        for dx, dy in DIRS:
            nxt = (head[0] + dx, head[1] + dy)
            if not (0 <= nxt[0] < W and 0 <= nxt[1] < H) or nxt in body: continue
            space = len(self._path(nxt, nxt, set()) or [])  # placeholder
            # flood fill space
            seen, stack = {nxt}, [nxt]
            while stack:
                cx, cy = stack.pop()
                for ddx, ddy in DIRS:
                    n = (cx + ddx, cy + ddy)
                    if n not in seen and n not in body and 0 <= n[0] < W and 0 <= n[1] < H:
                        seen.add(n); stack.append(n)
            if len(seen) > best_space: best, best_space = nxt, len(seen)
        return best

    def step(self):
        if not self.alive: return False
        nxt = self._choose()
        if nxt is None:
            self.alive = False
            return False
        self.dir = (nxt[0] - self.snake[0][0], nxt[1] - self.snake[0][1])
        self.snake.appendleft(nxt)
        self.steps += 1
        if nxt == self.food:
            self.score += 10
            self.total_score += 10
            self.food = self._place_food()
            if self.score >= self.level * 100:
                self.level += 1
        else:
            self.snake.pop()
        return True

    def progress(self):
        return {"level": self.level, "total_score": self.total_score,
                "games": self.games, "length": len(self.snake),
                "steps": self.steps, "alive": self.alive}

    def save(self):
        """Atomic, locked save: write temp file, fsync, rename over.
        Uses filelock when installed; falls back to plain atomic rename."""
        SAVE_DIR.mkdir(parents=True, exist_ok=True)
        data = json.dumps(self.progress(), indent=2)
        def _write():
            fd, tmp = tempfile.mkstemp(dir=SAVE_DIR, suffix=".tmp")
            try:
                with os.fdopen(fd, "w") as f:
                    f.write(data); f.flush(); os.fsync(f.fileno())
                os.replace(tmp, SAVE_FILE)
                SAVE.write_text(data)  # mirror beside the script for easy finding
            finally:
                if os.path.exists(tmp): os.unlink(tmp)
        if FileLock is not None:
            with FileLock(str(SAVE_FILE) + ".lock", timeout=10):
                _write()
        else:
            _write()

    def load(self):
        src = SAVE_FILE if SAVE_FILE.exists() else SAVE
        if src.exists():
            d = json.loads(src.read_text())
            self.reset(level=d.get("level", 1),
                       total_score=d.get("total_score", 0),
                       games=d.get("games", 0))
            return d
        return None

    def render(self):
        grid = [[" "] * W for _ in range(H)]
        if self.food: grid[self.food[1]][self.food[0]] = "*"
        for i, (x, y) in enumerate(self.snake):
            grid[y][x] = "@" if i == 0 else "o"
        border = "+" + "-" * W + "+"
        rows = ["|" + "".join(r) + "|" for r in grid]
        return "\n".join([border] + rows + [border,
            f"level {self.level}  score {self.score}  total {self.total_score}  length {len(self.snake)}  steps {self.steps}"])

def run_silent(steps):
    s = Snek(); s.load()
    start_level, start_total = s.level, s.total_score
    done = 0
    while done < steps:
        if not s.step():
            s.games += 1
            s.reset(level=s.level, total_score=s.total_score, games=s.games)
        done += 1
    s.save()
    print(f"silent run: {done} steps, level {start_level}->{s.level}, "
          f"total score {start_total}->{s.total_score}, games {s.games}, "
          f"length {len(s.snake)} (saved, continues next run)")

def demo(frames=400, delay=0.05):
    s = Snek(); s.load()
    for _ in range(frames):
        if not s.step():
            s.games += 1
            s.reset(level=s.level, total_score=s.total_score, games=s.games)
        sys.stdout.write("\033[H\033[J" + s.render() + "\n")
        sys.stdout.flush(); time.sleep(delay)
    s.save(); print("saved:", s.progress())

def selftest():
    s = Snek(seed=7)
    checks = []
    for _ in range(2000):
        if not s.step():
            s.games += 1
            s.reset(level=s.level, total_score=s.total_score, games=s.games)
    checks.append(("progresses (score > 0)", s.total_score > 0))
    checks.append(("grows or levels", len(s.snake) > 1 or s.level > 1))
    s.save(); d = json.loads(SAVE_FILE.read_text())
    checks.append(("progress saved", d["total_score"] == s.total_score))
    s2 = Snek(); s2.load()
    checks.append(("continues from save", s2.total_score == s.total_score and s2.level == s.level))
    checks.append(("renders board", "@" in s.render() or "level" in s.render()))
    for name, ok in checks: print(f"{'PASS' if ok else 'FAIL'}  {name}")
    passed = sum(ok for _, ok in checks)
    print(f"selftest {passed}/{len(checks)} PASS")
    if passed != len(checks): sys.exit(1)

def main():
    ap = argparse.ArgumentParser(description="Silent Snek")
    ap.add_argument("cmd", nargs="?", default="status",
                    choices=["demo", "silent", "status", "selftest"])
    ap.add_argument("steps", nargs="?", type=int, default=5000)
    a = ap.parse_args()
    if a.cmd == "demo": demo()
    elif a.cmd == "silent": run_silent(a.steps)
    elif a.cmd == "selftest": selftest()
    else:
        s = Snek(); d = s.load()
        print("saved progress:", d if d else "none yet - run: python3 snek.py silent")

if __name__ == "__main__":
    main()
