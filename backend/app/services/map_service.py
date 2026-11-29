"""AQI map: station values at a forecast offset + an IDW-interpolated surface over Delhi.

- offset 0 = the current reading (latest at or before the issue time, so replays work);
  offset h = the forecast P50 at issued_at + h.
- Surface: inverse-distance weighting (power 2) from every station with a value onto a
  ~1 km grid. `confidence` is 1 within 5 km of the nearest station and fades linearly
  to 0 at 12 km, so the map can show where the estimate is thin.
- Stale / no-data stations (live pipeline) are returned with aqi = null (grey marker)
  and are left out of the surface.
- Results are cached per offset and recomputed only when the latest issue time or the
  latest reading changes.
"""
import math
from datetime import datetime, timedelta
from threading import Lock

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.aqi import aqi_category, aqi_color
from app.models.forecast import Forecast
from app.models.reading import Reading
from app.models.station import INACTIVE_STATUSES, Station
from app.services.complaint_service import distance_m
from app.services.forecast_service import latest_forecast, latest_readings

OFFSETS = (0, 24, 48, 72)
LAT_MIN, LAT_MAX = 28.40, 28.88
LON_MIN, LON_MAX = 76.84, 77.35
CELL_KM = 1.0
DLAT = CELL_KM / 111.32
DLON = CELL_KM / (111.32 * math.cos(math.radians((LAT_MIN + LAT_MAX) / 2)))
ROWS = math.ceil((LAT_MAX - LAT_MIN) / DLAT)
COLS = math.ceil((LON_MAX - LON_MIN) / DLON)
FULL_CONFIDENCE_KM = 5.0
ZERO_CONFIDENCE_KM = 12.0
IDW_POWER = 2

_cache: dict[int, tuple[tuple, dict]] = {}
_lock = Lock()


def _signature(db: Session) -> tuple:
    statuses = tuple(db.execute(select(Station.id, Station.data_status).order_by(Station.id)).all())
    return (db.scalar(select(func.max(Forecast.issued_at))), db.scalar(select(func.max(Reading.ts))), statuses)


def _station_values(db: Session, offset_h: int) -> tuple[list[dict], datetime | None]:
    stations = db.scalars(select(Station).order_by(Station.name)).all()
    current = latest_readings(db)
    out: list[dict] = []
    valid_times: list[datetime] = []
    for s in stations:
        inactive = s.data_status in INACTIVE_STATUSES
        issued_at, rows = latest_forecast(db, s.id) if not inactive else (None, [])
        reading = current.get(s.id) if not inactive else None
        p_severe_max = max((r.prob_severe for r in rows), default=None)
        if offset_h == 0:
            value = float(reading.aqi) if reading else None
            p_severe_at = None
            valid = reading.ts if reading else None
        else:
            target = issued_at + timedelta(hours=offset_h) if issued_at else None
            point = next((r for r in rows if r.target_ts == target), None)
            value = point.p50 if point else None
            p_severe_at = point.prob_severe if point else None
            valid = target if point else None
        if valid is not None:
            valid_times.append(valid)
        out.append({
            "id": s.id,
            "code": s.code,
            "name": s.name,
            "lat": s.lat,
            "lon": s.lon,
            "aqi": round(value) if value is not None else None,
            "category": aqi_category(value) if value is not None else None,
            "color": aqi_color(value) if value is not None else None,
            "p_severe_at": round(p_severe_at, 3) if p_severe_at is not None else None,
            "p_severe_max_72h": round(p_severe_max, 3) if p_severe_max is not None else None,
            "issued_at": issued_at,
            "data_status": s.data_status,
        })
    return out, (max(valid_times) if valid_times else None)


def _confidence(nearest_km: float) -> float:
    if nearest_km <= FULL_CONFIDENCE_KM:
        return 1.0
    span = ZERO_CONFIDENCE_KM - FULL_CONFIDENCE_KM
    return max(0.0, 1.0 - (nearest_km - FULL_CONFIDENCE_KM) / span)


def idw_value(lat: float, lon: float, points: list[tuple[float, float, float]]) -> tuple[float, float]:
    """(IDW AQI estimate, km to the nearest station) at one point; points = (lat, lon, aqi).

    Shared by the map surface and the safer-route exposure estimate.
    """
    num = den = 0.0
    nearest = math.inf
    for plat, plon, v in points:
        d = distance_m(lat, lon, plat, plon) / 1000
        nearest = min(nearest, d)
        if d < 1e-3:
            return v, d
        w = 1.0 / d**IDW_POWER
        num += w * v
        den += w
    return num / den, nearest


def station_series(db: Session) -> tuple[datetime | None, list[dict]]:
    """Per active station: {lat, lon, values: {offset_h: aqi}} with offset 0 = the current
    reading and 1..72 = forecast P50 at issued_at + h. Stale / no-data stations are left
    out (as on the map). Returns (latest issued_at, stations). Loaded once per request so
    many hours can be evaluated without more queries.
    """
    current = latest_readings(db)
    issued: list[datetime] = []
    out: list[dict] = []
    for s in db.scalars(select(Station).order_by(Station.name)):
        if s.data_status in INACTIVE_STATUSES:
            continue
        issued_at, rows = latest_forecast(db, s.id)
        values: dict[int, float] = {}
        reading = current.get(s.id)
        if reading is not None:
            values[0] = float(reading.aqi)
        if issued_at is not None:
            issued.append(issued_at)
            for r in rows:
                h = round((r.target_ts - issued_at).total_seconds() / 3600)
                if 1 <= h <= 72:
                    values[h] = float(r.p50)
        if values:
            out.append({"id": s.id, "name": s.name, "lat": s.lat, "lon": s.lon, "values": values})
    return (max(issued) if issued else None), out


def points_at(series: list[dict], offset_h: int) -> list[tuple[float, float, float]]:
    """(lat, lon, aqi) of every station that has a value at offset_h."""
    return [(s["lat"], s["lon"], s["values"][offset_h]) for s in series if offset_h in s["values"]]


def _surface(points: list[tuple[float, float, float]]) -> list[dict]:
    """Cells ordered north→south (row), then west→east (column)."""
    cells: list[dict] = []
    if not points:
        return cells
    for r in range(ROWS):
        lat = LAT_MAX - (r + 0.5) * DLAT
        for c in range(COLS):
            lon = LON_MIN + (c + 0.5) * DLON
            aqi, nearest = idw_value(lat, lon, points)
            cells.append({
                "lat": round(lat, 5),
                "lon": round(lon, 5),
                "aqi": round(aqi, 1),
                "confidence": round(_confidence(nearest), 3),
            })
    return cells


def map_surface(db: Session, offset_h: int) -> dict:
    sig = _signature(db)
    with _lock:
        hit = _cache.get(offset_h)
        if hit and hit[0] == sig:
            return hit[1]

    stations, valid_at = _station_values(db, offset_h)
    pts = [(s["lat"], s["lon"], float(s["aqi"])) for s in stations if s["aqi"] is not None]
    result = {
        "offset_h": offset_h,
        "valid_at": valid_at,
        "grid": {
            "lat_min": LAT_MIN,
            "lat_max": LAT_MIN + ROWS * DLAT,
            "lon_min": LON_MIN,
            "lon_max": LON_MIN + COLS * DLON,
            "rows": ROWS,
            "cols": COLS,
            "cell_km": CELL_KM,
        },
        "cells": _surface(pts),
        "stations": stations,
    }
    with _lock:
        _cache[offset_h] = (sig, result)
    return result
