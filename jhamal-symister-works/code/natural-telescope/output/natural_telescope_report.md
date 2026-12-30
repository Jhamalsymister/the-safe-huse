<!-- Copyright (C) 2026 Jhamal Symister. Licensed under the GNU General Public License v2.0. -->

# Natural Telescope — hydrogen line report

Target: cassiopeia (Cassiopeia / Perseus arm) (Galactic l=120.0, b=0.0, beam 0.2 deg)
Rest frequency: 1420.40575177 MHz (21 cm HI line)

## REAL — measured from the survey spectrum
- Source: Bonn HI survey server profile (EBHIS 100 m Effelsberg /
  GASS 64 m Parkes / LAB 25 m Dwingeloo; HI4PI family).
- Channels: 621 (-399.3 to 399.4 km/s LSR, spacing 1.29 km/s)
- Peak brightness temperature: 87.27 K at v_lsr = -54.0 km/s
- Integrated intensity (positive channels): 4221.5 K km/s
- HI column density N_HI = 1.823e18 x W = 7.696e21 cm^-2 (optically thin)
- Survey header N_HI: 7.66e21 cm^-2
- Line frequency at LSR peak: 1420.6616 MHz

## RESEARCH — derived (approximate)
- Earth orbital projection toward target today: -12.99 km/s
- Topocentric peak velocity today: -66.99 km/s
- Tune a receiver to: 1420.7232 MHz (approx, for the line peak today)
- Flat rotation curve (V0=220 km/s, R0=8.2 kpc): R = 11.44 kpc, distance ≈ 4.87 kpc (outer Galaxy, unique)

## CONCEPT — the natural telescope
The Galaxy's hydrogen is the optics: frequency selects velocity,
velocity selects a ring of gas at a Galactocentric radius, and
scanning l maps the spiral structure. This program is the
frequency-to-structure connector; the photons were collected by
real 25-100 m telescopes whose survey data is public.

## Live 1420 MHz check
- CAMRAS Dwingeloo: no live 1420 MHz band (11 bands, top 437.9 MHz)
- SatNOGS: recent vetted observations fetched; 1420 MHz HI coverage is rare on this satellite network (check per-station L-band capability)

## Spectrum (ASCII, max-binned)
```
|                         #                                  
|                         ##                                 
|                         ##                                 
|                         ##                                 
|                         ###  #                             
|                         ###  #                             
|                         ### ##                             
|                         ### ##                             
|                      # #######                             
|                      # #######                             
|                      #########                             
|                      #########                             
+------------------------------------------------------------
v_lsr -399.0 km/s                                    399.0 km/s   (peak Tb 87.3 K)
```

Legality: receive-only analysis of public radio-astronomy data.
1400-1427 MHz is a protected radio-astronomy band; nothing here
transmits. Survey credit: HI4PI Collaboration (2016), A&A 594, A116;
EBHIS/GASS/LAB via the Bonn HI survey server.
