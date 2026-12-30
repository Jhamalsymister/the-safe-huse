# Silent Snek

Copyright (C) 2026 Jhamal Symister. Licensed under the GNU General Public License v2.0.

Drawn by Jhamal Symister. A snake that progresses silently and continues.
Pure Python, no dependencies, no network, no sound.

It plays itself with safe pathfinding (shortest path to food only when the
tail stays reachable, otherwise tail-chase / max-space survival), levels up
every 100 points per level, saves progress to `snek_progress.json`, and
resumes from that save on every run.

```sh
python3 snek.py demo          # watch it play
python3 snek.py silent 5000   # 5000 silent steps, progress logged + saved
python3 snek.py status        # saved progress
python3 snek.py selftest      # 5/5 PASS
```

Licence: GNU GPL v2.0.
