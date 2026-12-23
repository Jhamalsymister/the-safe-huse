<!-- Copyright (C) 2026 Jhamal Symister. Licensed under the GNU General Public License v2.0. -->

# VOX Link

Bluetooth engineering for .vox blueprint transfers — by Jhamal Symister.

`vox_link.py` (Python math/physics/engineering): .vox file-size math,
BLE PHY speeds (4.2 1M, 5.0 2M, Coded S=2/S=8), real transfer times
for the hologram/fraud/quantum shield models, 2.4 GHz link budget
(Friis), and the safe/legal recipe: 2M PHY + Data Length Extension +
MTU 247, licence-exempt 2.4 GHz (ISED RSS-210 / FCC Part 15),
LE Secure Connections pairing with bonding, resolvable private
addresses. Never "Just Works" pairing for anything sensitive.

`vox_link.erl` + `vox_sup.erl` (Erlang): supervised concurrent BLE
link manager — each link chunks payloads at MTU-3 and accounts
transfer time; a crashed link restarts without dropping the others.
Simulated radios (no Bluetooth hardware); the math is real.

Original work. Repository licence: GPL-2.0 (see ../LICENSE.txt).

## Run it

```bash
python3 vox_link.py
erlc vox_link.erl vox_sup.erl run.erl && erl -noshell -s run main
```
