"""Safer route: compare OSRM route alternatives by estimated pollution exposure.

1. Routes: the public OSRM demo server (router.project-osrm.org), alternatives=3,
   full GeoJSON geometry, 8 s timeout, results cached for an hour. NOTE: the demo server
   only has a car profile, so foot/cycling requests come back as road routes; for walk
   and bike the duration is re-estimated from the distance (4.8 / 14 km/h).
2. Exposure: each route is sampled every ~300 m. Each segment's AQI is the IDW estimate
   (map_service.idw_value, same method as the map surface) at the hour the traveller
   reaches it: offset 0 = current readings, 1..72 = forecast P50. Exposure = sum of
   AQI x minutes; average AQI = exposure / duration.
3. Routes are sorted by exposure; each reports % less exposure and extra minutes vs the
   fastest. A "leave later" tip checks the next 12 departure hours for the cleanest route.
4. If OSRM fails: a straight-line estimate (one route, flagged fallback) + the error.
"""
import math
import time
from datetime import datetime, timedelta
from threading import Lock

import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.aqi import aqi_category
from app.models.forecast import Forecast
from app.models.station import Station
from app.services.complaint_service import distance_m
from app.services.forecast_service import FORECAST_SPAN, latest_forecast, readings_between
from app.services.map_service import idw_value, points_at, station_series
from app.services.plan_service import reference_time

OSRM_URL = "https://router.project-osrm.org/route/v1/{profile}/{lon1},{lat1};{lon2},{lat2}"
PROFILES = {"walk": "foot", "bike": "cycling", "drive": "driving"}
SPEED_KMH = {"walk": 4.8, "bike": 14.0, "drive": 25.0}  # walk/bike durations; drive only for the fallback
OSRM_TIMEOUT = httpx.Timeout(8.0, connect=4.0)
CACHE_TTL_S = 3600
CACHE_MAX = 200
SAMPLE_M = 300
MAX_OFFSET_H = 72
TIP_SEARCH_H = 12
TIP_MIN_GAIN = 0.10
MAX_TRIP_KM = 80

# Rough NCR box: requests outside it are rejected (no AQI data out there).
LAT_RANGE = (28.2, 29.1)
LON_RANGE = (76.7, 77.7)

_cache: dict[tuple, tuple[float, list[dict]]] = {}
_lock = Lock()


class RouteError(Exception):
    """Bad input the user should fix (HTTP 422)."""


class NoAqiData(Exception):
    """No station has readings or a forecast (HTTP 409)."""


# --- OSRM -------------------------------------------------------------------------------

def _osrm(mode: str, a: tuple[float, float], b: tuple[float, float]) -> list[dict]:
    key = (mode, round(a[0], 5), round(a[1], 5), round(b[0], 5), round(b[1], 5))
    now = time.monotonic()
    with _lock:
        hit = _cache.get(key)
        if hit and now - hit[0] < CACHE_TTL_S:
            return hit[1]
    url = OSRM_URL.format(profile=PROFILES[mode], lon1=a[1], lat1=a[0], lon2=b[1], lat2=b[0])
    params = {"alternatives": 3, "overview": "full", "geometries": "geojson"}
    resp = httpx.get(url, params=params, timeout=OSRM_TIMEOUT, headers={"User-Agent": "vayora/0.1"})
    resp.raise_for_status()
    data = resp.json()
    if data.get("code") != "Ok" or not data.get("routes"):
        raise RuntimeError(data.get("message") or data.get("code") or "no route found")
    routes = [
        {
            "geometry": [(lat, lon) for lon, lat in r["geometry"]["coordinates"]],
            "distance_m": float(r["distance"]),
            "duration_s": float(r["duration"]),
        }
        for r in data["routes"]
    ]
    with _lock:
        if len(_cache) >= CACHE_MAX:
            _cache.pop(min(_cache, key=lambda k: _cache[k][0]))
        _cache[key] = (now, routes)
    return routes


# --- Exposure -----------------------------------------------------------------------------

def _samples(coords: list[tuple[float, float]]) -> list[tuple[float, float, float]]:
    """(lat, lon, metres from start) every SAMPLE_M along the polyline, plus the end."""
    out = [(coords[0][0], coords[0][1], 0.0)]
    travelled = 0.0
    next_at = SAMPLE_M
    for (la1, lo1), (la2, lo2) in zip(coords, coords[1:]):
        seg = distance_m(la1, lo1, la2, lo2)
        while seg > 0 and travelled + seg >= next_at:
            f = (next_at - travelled) / seg
            out.append((la1 + (la2 - la1) * f, lo1 + (lo2 - lo1) * f, next_at))
            next_at += SAMPLE_M
        travelled += seg
    if travelled - out[-1][2] > 1:
        out.append((coords[-1][0], coords[-1][1], travelled))
    return out


class Air:
    """AQI estimates by (point, hour offset), backed by one station_series load."""

    def __init__(self, series: list[dict]) -> None:
        self.series = series
        self._points: dict[int, list] = {}
        available = sorted({h for s in series for h in s["values"]})
        self.available = available

    def points(self, h: int) -> list[tuple[float, float, float]]:
        if h not in self._points:
            # Use the nearest hour that has data (e.g. offset 0 without readings).
            best = min(self.available, key=lambda x: (abs(x - h), x)) if self.available else None
            self._points[h] = points_at(self.series, best) if best is not None else []
        return self._points[h]

    def aqi(self, lat: float, lon: float, h: int) -> float | None:
        pts = self.points(h)
        return idw_value(lat, lon, pts)[0] if pts else None


def _exposure(air: Air, samples: list[tuple[float, float, float]], duration_s: float, depart_h: float) -> tuple[float, float]:
    """(exposure AQI·min, average AQI) for a trip leaving at offset depart_h."""
    total_m = samples[-1][2] or 1.0
    minutes = duration_s / 60
    exposure = weight = 0.0
    for (la1, lo1, d1), (la2, lo2, d2) in zip(samples, samples[1:]):
        seg_min = (d2 - d1) / total_m * minutes
        mid_h = depart_h + (d1 + d2) / 2 / total_m * minutes / 60
        h = min(MAX_OFFSET_H, max(0, math.floor(mid_h)))
        v = air.aqi((la1 + la2) / 2, (lo1 + lo2) / 2, h)
        if v is None:
            continue
        exposure += v * seg_min
        weight += seg_min
    avg = exposure / weight if weight else 0.0
    # Scale to the full trip if some segments had no estimate.
    return (avg * minutes if weight else 0.0), avg


def _breakdown(air: Air, samples: list[tuple[float, float, float]], duration_s: float, depart_h: float) -> tuple[float, dict[str, float]]:
    """(max segment AQI, minutes per AQI category) along a trip — for health precautions."""
    total_m = samples[-1][2] or 1.0
    minutes = duration_s / 60
    peak = 0.0
    by_cat: dict[str, float] = {}
    for (la1, lo1, d1), (la2, lo2, d2) in zip(samples, samples[1:]):
        seg_min = (d2 - d1) / total_m * minutes
        mid_h = depart_h + (d1 + d2) / 2 / total_m * minutes / 60
        h = min(MAX_OFFSET_H, max(0, math.floor(mid_h)))
        v = air.aqi((la1 + la2) / 2, (lo1 + lo2) / 2, h)
        if v is None:
            continue
        peak = max(peak, v)
        cat = aqi_category(v)
        by_cat[cat] = by_cat.get(cat, 0.0) + seg_min
    return peak, {k: round(v, 1) for k, v in by_cat.items()}


# --- Compare --------------------------------------------------------------------------------

def _clock(db: Session, anchor: datetime | None) -> tuple[str, datetime]:
    """(mode, "now") from the station holding the latest issue."""
    if anchor is None:
        return reference_time(None, [])
    sid = db.scalar(select(Forecast.station_id).where(Forecast.issued_at == anchor).limit(1))
    station = db.get(Station, sid) if sid else None
    if station is None:
        return reference_time(anchor, [])
    issued_at, _ = latest_forecast(db, station.id)
    actuals = readings_between(db, station.id, issued_at, issued_at + FORECAST_SPAN, include_start=False) if issued_at else []
    return reference_time(issued_at, actuals)


def _check(lat: float, lon: float, label: str) -> None:
    if not (LAT_RANGE[0] <= lat <= LAT_RANGE[1] and LON_RANGE[0] <= lon <= LON_RANGE[1]):
        raise RouteError(f"The {label} point is outside Delhi NCR, where we have no air-quality data.")


def compare_routes(db: Session, a: tuple[float, float], b: tuple[float, float], mode: str, depart_in_h: int) -> dict:
    _check(*a, "start")
    _check(*b, "destination")
    straight = distance_m(a[0], a[1], b[0], b[1])
    if straight < 50:
        raise RouteError("Start and destination are the same place. Pick two different points.")
    if straight > MAX_TRIP_KM * 1000:
        raise RouteError(f"That trip is longer than {MAX_TRIP_KM} km. Pick points within Delhi.")

    anchor, series = station_series(db)
    if not series:
        raise NoAqiData("There is no current AQI data or forecast to estimate exposure from.")
    air = Air(series)
    mode_name, now = _clock(db, anchor)
    now_offset = max(0.0, (now - anchor).total_seconds() / 3600) if anchor else 0.0
    depart_h = min(float(MAX_OFFSET_H), now_offset + depart_in_h)

    notes: list[str] = []
    error: str | None = None
    fallback = False
    try:
        raw = _osrm(mode, a, b)
        if mode in ("walk", "bike"):
            for r in raw:
                r["duration_s"] = r["distance_m"] / 1000 / SPEED_KMH[mode] * 3600
            notes.append(
                f"Routes come from the public OSRM server's road network; {mode} times are estimated at "
                f"{SPEED_KMH[mode]:g} km/h."
            )
    except (httpx.HTTPError, RuntimeError, ValueError, KeyError) as exc:
        fallback = True
        error = f"The routing service is unavailable right now ({type(exc).__name__}). Showing a straight-line estimate instead."
        dist = straight * 1.3  # typical road detour factor
        raw = [{
            "geometry": [a, b],
            "distance_m": dist,
            "duration_s": dist / 1000 / SPEED_KMH[mode] * 3600,
        }]
        notes.append("Straight-line estimate: distance × 1.3 for road detours; the line is not a real path.")

    routes = []
    for i, r in enumerate(raw):
        samples = _samples(r["geometry"])
        exposure, avg = _exposure(air, samples, r["duration_s"], depart_h)
        peak, by_cat = _breakdown(air, samples, r["duration_s"], depart_h)
        routes.append({**r, "id": i, "samples": samples, "exposure": exposure, "avg_aqi": avg, "max_aqi": peak, "minutes_by_category": by_cat})

    fastest = min(routes, key=lambda r: r["duration_s"])
    out_routes = []
    for r in sorted(routes, key=lambda r: (r["exposure"], r["duration_s"])):
        less = (fastest["exposure"] - r["exposure"]) / fastest["exposure"] * 100 if fastest["exposure"] else 0.0
        out_routes.append({
            "id": r["id"],
            "geometry": [[round(lat, 6), round(lon, 6)] for lat, lon in r["geometry"]],
            "distance_m": round(r["distance_m"]),
            "duration_s": round(r["duration_s"]),
            "avg_aqi": round(r["avg_aqi"], 1),
            "category": aqi_category(r["avg_aqi"]) if r["avg_aqi"] else None,
            "max_aqi": round(r["max_aqi"], 1),
            "minutes_by_category": r["minutes_by_category"],
            "exposure": round(r["exposure"], 1),
            "exposure_index": round(r["exposure"] / 60, 1),  # AQI-hours
            "pct_less_than_fastest": round(less, 1),
            "extra_min_vs_fastest": round((r["duration_s"] - fastest["duration_s"]) / 60, 1),
            "is_fastest": r is fastest,
            "is_cleanest": False,
        })
    out_routes[0]["is_cleanest"] = True

    # Leave-later tip for the cleanest route.
    tip = None
    cleanest = next(r for r in routes if r["id"] == out_routes[0]["id"])
    base = cleanest["exposure"]
    best_gain, best_k = 0.0, None
    for k in range(1, TIP_SEARCH_H + 1):
        h = depart_h + k
        if h + cleanest["duration_s"] / 3600 > MAX_OFFSET_H:
            break
        exp, _ = _exposure(air, cleanest["samples"], cleanest["duration_s"], h)
        gain = (base - exp) / base if base else 0.0
        if gain > best_gain:
            best_gain, best_k = gain, k
    if best_k is not None and best_gain >= TIP_MIN_GAIN:
        _, tip_avg = _exposure(air, cleanest["samples"], cleanest["duration_s"], depart_h + best_k)
        tip = {
            "depart_in_h": depart_in_h + best_k,
            "depart_at": now + timedelta(hours=depart_in_h + best_k),
            "pct_less": round(best_gain * 100, 1),
            "avg_aqi": round(tip_avg, 1),
            "category": aqi_category(tip_avg),
        }

    return {
        "mode": mode_name,
        "issued_at": anchor,
        "reference_time": now,
        "depart_in_h": depart_in_h,
        "depart_at": now + timedelta(hours=depart_in_h),
        "travel_mode": mode,
        "fallback": fallback,
        "error": error,
        "notes": notes,
        "routes": out_routes,
        "tip": tip,
    }
