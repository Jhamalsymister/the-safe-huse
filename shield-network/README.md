<!-- Copyright (C) 2026 Jhamal Symister. Licensed under the GNU General Public License v2.0. -->

# Shield Network

Three shields, connected — by Jhamal Symister.

- **Hologram Satellite** (Binary Scripture Hologram)
- **Fraud Shield** (Fraud Protector FP-001)
- **Quantum Shield** (Quantum Force Field Blueprint QFFB-001)

`shield_network.py` builds each node's .vox model, runs every file
through a strict connection filter (bad magic, broken chunks, palette
overflow, out-of-bounds voxels, trailing garbage are rejected with a
reason — only clean blueprinting math connects), computes combined
power/accuracy/sync numbers, and writes a SHA-256 hash-chained
provenance ledger so every file is legally retraceable to its origin.

`shield_nodes.erl` runs the three nodes as supervised Erlang
gen_servers: full-mesh connections, bad-coding payloads filtered at
the boundary, crashed nodes restarted by the supervisor.

Original work. Repository licence: GPL-2.0 (see ../LICENSE.txt).
Honest labels: design/simulation study; shields are concept models,
the filter, math, and provenance chain are real and tested.

## Run it

```bash
python3 shield_network.py
erlc shield_nodes.erl run_nodes.erl && erl -noshell -s run_nodes main
```
