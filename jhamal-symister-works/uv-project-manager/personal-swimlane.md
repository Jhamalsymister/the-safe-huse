# Jay's personal swimlane for Astral uv

Copyright (C) 2026 Jhamal Symister. Licensed under the GNU General Public License v2.0.

Drawn by Jhamal Symister. How uv flows through my projects — who does what.

```mermaid
flowchart LR
    subgraph Jay["Jay"]
        n0(["Write code / ask Muse"])
        n6(["Ship / publish"])
    end
    subgraph uvpm["uvpm (my manager)"]
        n1["Discover pyproject projects"]
        n2{"Lockfile exists?"}
    end
    subgraph uv["Astral uv"]
        n3["uv lock"]
        n4["uv sync environment"]
        n5["uv run tests / tools"]
    end
    n0 --> n1
    n1 --> n2
    n2 -->|missing| n3
    n2 -->|present| n4
    n3 --> n4
    n4 --> n5
    n5 -->|pass| n6
```

Lanes: Jay decides and ships; uvpm discovers and checks; Astral uv
(astral-sh/uv, credited to its makers, MIT/Apache-2.0) locks, syncs and
runs. Personal workflow diagram kept in my fork — not an upstream change.
