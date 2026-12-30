# Copyright (C) 2026 Jhamal Symister
# Licensed under the GNU General Public License v2.0.

"""Satellite geometry + optical link budget (same physics as the web model).

Receive/model only: this code never uplinks, transmits, points hardware, or
connects to any satellite system. The only network call is a read of the
public ISS position feed (wheretheiss.at), polled no faster than every 10 s.
"""
from __future__ import annotations

import json
import math
import time
import urllib.request
from dataclasses import dataclass

R_EARTH_KM = 6371.0
GEO_RADIUS_KM = 42164.0
C_KM_S = 299792.458

# Approximate public GEO slot longitudes (degrees, east positive). RESEARCH.
GEO_SATELLITES = {
    "goes19": ("GOES-19 East", -75.2),
    "goes18": ("GOES-18 West", -137.2),
    "anikf2": ("Anik F2", -111.1),
    "anikg1": ("Anik G1", -107.3),
    "telstar19v": ("Telstar 19V", -63.0),
    "intelsat35e": ("Intelsat 35e", -34.5),
}

ISS_API = "https://api.wheretheiss.at/v1/satellites/25544"
MIN_POLL_S = 10.0


@dataclass
class LookAngles:
    elevation_deg: float
    azimuth_deg: float
    slant_km: float
    light_time_ms: float


def _ecef(lat_deg: float, lon_deg: float, radius_km: float):
    lat, lon = math.radians(lat_deg), math.radians(lon_deg)
    return (radius_km * math.cos(lat) * math.cos(lon),
            radius_km * math.cos(lat) * math.sin(lon),
            radius_km * math.sin(lat))


def look_angles(station_lat: float, station_lon: float,
                sat_lat: float, sat_lon: float,
                sat_radius_km: float) -> LookAngles:
    sx, sy, sz = _ecef(station_lat, station_lon, R_EARTH_KM)
    tx, ty, tz = _ecef(sat_lat, sat_lon, sat_radius_km)
    dx, dy, dz = tx - sx, ty - sy, tz - sz
    slant = math.sqrt(dx * dx + dy * dy + dz * dz)
    lat, lon = math.radians(station_lat), math.radians(station_lon)
    # ENU basis at the station.
    east = (-math.sin(lon), math.cos(lon), 0.0)
    north = (-math.sin(lat) * math.cos(lon),
             -math.sin(lat) * math.sin(lon), math.cos(lat))
    up = (math.cos(lat) * math.cos(lon),
          math.cos(lat) * math.sin(lon), math.sin(lat))
    e = dx * east[0] + dy * east[1] + dz * east[2]
    n = dx * north[0] + dy * north[1] + dz * north[2]
    u = dx * up[0] + dy * up[1] + dz * up[2]
    elevation = math.degrees(math.asin(u / slant))
    azimuth = (math.degrees(math.atan2(e, n)) + 360.0) % 360.0
    return LookAngles(elevation, azimuth, slant, slant / C_KM_S * 1000.0)


@dataclass
class LinkBudget:
    eta: float            # total channel transmittance
    loss_db: float
    qber: float           # modelled QBER incl. background
    spot_radius_m: float
    signal_cps: float     # detected signal count rate at the clock rate


def link_budget(slant_km: float, elevation_deg: float,
                wavelength_nm: float = 850.0, tx_aperture_m: float = 0.5,
                rx_aperture_m: float = 1.0, clock_hz: float = 1e9,
                background_cps: float = 1000.0,
                optical_error: float = 0.01) -> LinkBudget:
    """Diffraction + atmosphere + pointing + optics/detector budget."""
    if elevation_deg <= 0:
        return LinkBudget(0.0, float("inf"), 0.5, float("inf"), 0.0)
    lam = wavelength_nm * 1e-9
    slant_m = slant_km * 1000.0
    spot_r = 1.22 * lam * slant_m / tx_aperture_m  # Airy radius at ground
    capture = min(1.0, (math.pi * (rx_aperture_m / 2) ** 2)
                  / (math.pi * spot_r ** 2))
    atmosphere = math.exp(-0.20 / math.sin(math.radians(elevation_deg)))
    pointing = 0.80
    optics_detector = 0.50 * 0.60
    eta = capture * atmosphere * pointing * optics_detector
    signal = clock_hz * eta
    qber = optical_error + 0.5 * background_cps / max(signal + background_cps, 1.0)
    return LinkBudget(eta=eta, loss_db=-10.0 * math.log10(eta),
                      qber=min(qber, 0.5), spot_radius_m=spot_r,
                      signal_cps=signal)


class ISSFeed:
    """Live public ISS position, polled at most once per MIN_POLL_S."""

    def __init__(self, min_poll_s: float = MIN_POLL_S):
        self.min_poll_s = max(min_poll_s, MIN_POLL_S)
        self._last_fetch = 0.0
        self._cache: dict | None = None

    def position(self) -> dict:
        now = time.monotonic()
        if self._cache is not None and now - self._last_fetch < self.min_poll_s:
            return self._cache
        req = urllib.request.Request(
            ISS_API, headers={"User-Agent": "qkd-lab (model only)"})
        with urllib.request.urlopen(req, timeout=10) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        self._cache = {
            "latitude": float(data["latitude"]),
            "longitude": float(data["longitude"]),
            "altitude_km": float(data["altitude"]),
            "velocity_kmh": float(data.get("velocity", 0.0)),
            "live": True,
        }
        self._last_fetch = now
        return self._cache


def simulated_iss(t_s: float) -> dict:
    """Labelled SIMULATED circular-orbit ISS (420 km, 51.6 deg, 92.8 min).
    Used only when the live feed is unreachable or --simulate is given;
    never presented as live."""
    period = 92.8 * 60.0
    phase = 2.0 * math.pi * (t_s % period) / period
    incl = math.radians(51.6)
    lat = math.degrees(math.asin(math.sin(incl) * math.sin(phase)))
    lon = (math.degrees(math.atan2(math.cos(incl) * math.sin(phase),
                                   math.cos(phase)))
           - 360.0 * t_s / 86164.0 + 180.0) % 360.0 - 180.0
    return {"latitude": lat, "longitude": lon, "altitude_km": 420.0,
            "velocity_kmh": 27560.0, "live": False}
