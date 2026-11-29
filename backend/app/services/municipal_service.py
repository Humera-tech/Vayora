"""Municipal console: GRAP countdown and hotspot ranking (admin only).

GRAP
- City-wide AQI per forecast hour = mean P50 over active stations (stale / no-data
  stations excluded) that have that hour; hours with fewer than half of them are skipped.
- P(city mean > threshold): Normal(mean P50, sigma), sigma = the mean of the stations'
  sigmas from (P90 - P10) / 2.563. Averaging sigmas (rather than shrinking them) assumes
  station errors move together, which they largely do (shared weather) — conservative.
- "Likely" = first hour with P >= 0.5. Current stage = mean of the latest readings.

Hotspots
- Per active station: 72 h peak P50, max P(Severe), hours with P50 > 300, and citizen
  complaints within 3 km in the last 30 days (by type and status).
- Risk score 0–100 = 35 x peak/500 + 35 x max P(Severe) + 15 x hours>300/72
  + 15 x min(open complaints, 10)/10.
- Rule-based actions per complaint type; high AQI with no complaints -> sprinkling +
  awareness.
"""
import math
from collections import Counter
from datetime import datetime, timedelta, timezone

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.aqi import aqi_category
from app.core.grap import GRAP_MEASURES, GRAP_STAGES, grap_stage, stage_rank
from app.models.complaint import COMPLAINT_STATUSES, COMPLAINT_TYPES, Complaint
from app.models.forecast import Forecast
from app.models.station import INACTIVE_STATUSES, Station
from app.services.complaint_service import distance_m
from app.services.forecast_service import FORECAST_SPAN, latest_forecast, latest_readings, readings_between
from app.services.plan_service import reference_time

Z90 = 1.2815515655446004
LIKELY = 0.5
HOTSPOT_RADIUS_M = 3000
COMPLAINT_DAYS = 30
OPEN_STATUSES = ("received", "in_progress")

ACTIONS = {
    "construction_dust": "Inspect construction sites nearby: covers, wind screens, water sprinkling.",
    "garbage_burning": "Enforcement drive against open waste burning; clear dumped garbage.",
    "vehicle_smoke": "Traffic and PUC checks on smoky vehicles; ease congestion points.",
    "industrial_emission": "Inspect industrial units and DG sets for emission compliance.",
    "other": "Field visit to verify the reported source.",
}
NO_COMPLAINT_ACTION = "High AQI with no reports: road dust sprinkling and a local awareness drive."
ROUTINE_ACTION = "Routine monitoring; no action needed right now."


def _p_above(threshold: float, mean: float, sigma: float) -> float:
    return 0.5 * math.erfc((threshold - mean) / (max(sigma, 1e-6) * math.sqrt(2)))


def _clock(db: Session) -> tuple[str, datetime, datetime | None]:
    """(mode, "now", latest issued_at) — the issue time in a replay, otherwise now."""
    anchor = db.scalar(select(func.max(Forecast.issued_at)))
    if anchor is None:
        mode, now = reference_time(None, [])
        return mode, now, None
    sid = db.scalar(select(Forecast.station_id).where(Forecast.issued_at == anchor).limit(1))
    actuals = readings_between(db, sid, anchor, anchor + FORECAST_SPAN, include_start=False) if sid else []
    mode, now = reference_time(anchor, actuals)
    return mode, now, anchor


def _active(db: Session) -> list[Station]:
    return [s for s in db.scalars(select(Station).order_by(Station.name)) if s.data_status not in INACTIVE_STATUSES]


# --- GRAP --------------------------------------------------------------------------------

def grap(db: Session) -> dict:
    mode, now, issued_at = _clock(db)
    stations = _active(db)
    current = latest_readings(db, [s.id for s in stations])

    per_hour: dict[datetime, list] = {}
    per_station: dict[int, list] = {}
    for s in stations:
        _, rows = latest_forecast(db, s.id)
        rows = [r for r in rows if r.target_ts > now]
        per_station[s.id] = rows
        for r in rows:
            per_hour.setdefault(r.target_ts, []).append(r)

    need = max(1, math.ceil(len([s for s in stations if per_station.get(s.id)]) / 2))
    hours = []
    for ts in sorted(per_hour):
        rows = per_hour[ts]
        if len(rows) < need:
            continue
        mean = sum(r.p50 for r in rows) / len(rows)
        sigma = sum((r.p90 - r.p10) / (2 * Z90) for r in rows) / len(rows)
        hours.append({
            "target_ts": ts,
            "mean_p50": round(mean, 1),
            "stage": grap_stage(mean),
            "prob": {name: round(_p_above(above, mean, sigma), 3) for name, above in GRAP_STAGES},
            "stations": len(rows),
        })

    now_values = [float(r.aqi) for r in current.values()]
    city_now = round(sum(now_values) / len(now_values), 1) if now_values else None
    current_stage = grap_stage(city_now)

    escalations = []
    for name, above in GRAP_STAGES:
        likely = next((h for h in hours if h["prob"][name] >= LIKELY), None)
        peak = max(hours, key=lambda h: h["prob"][name]) if hours else None
        escalations.append({
            "stage": name,
            "threshold": above,
            "likely_at": likely["target_ts"] if likely else None,
            "hours_until": round((likely["target_ts"] - now).total_seconds() / 3600) if likely else None,
            "prob_at": likely["prob"][name] if likely else None,
            "max_prob": peak["prob"][name] if peak else None,
            "max_prob_at": peak["target_ts"] if peak else None,
            "above_current": stage_rank(name) > stage_rank(current_stage),
        })
    next_up = next((e for e in escalations if e["above_current"] and e["likely_at"]), None)

    peak_hour = max(hours, key=lambda h: h["mean_p50"]) if hours else None
    drivers = []
    if peak_hour:
        for s in stations:
            rows = per_station.get(s.id) or []
            at_peak = next((r for r in rows if r.target_ts == peak_hour["target_ts"]), None)
            if at_peak is None:
                continue
            drivers.append({
                "station_id": s.id,
                "name": s.name,
                "p50_at_peak": round(at_peak.p50, 1),
                "above_city": round(at_peak.p50 - peak_hour["mean_p50"], 1),
                "max_p50_72h": round(max(r.p50 for r in rows), 1),
                "max_prob_severe": round(max(r.prob_severe for r in rows), 3),
            })
        drivers.sort(key=lambda d: -d["p50_at_peak"])

    return {
        "mode": mode,
        "issued_at": issued_at,
        "reference_time": now,
        "thresholds": [{"stage": n, "above": a} for n, a in GRAP_STAGES],
        "measures": GRAP_MEASURES,
        "current": {"city_aqi": city_now, "category": aqi_category(city_now) if city_now is not None else None,
                    "stage": current_stage, "stations": len(now_values)},
        "next": next_up,
        "escalations": escalations,
        "peak": peak_hour and {"target_ts": peak_hour["target_ts"], "mean_p50": peak_hour["mean_p50"], "stage": peak_hour["stage"]},
        "hours": hours,
        "drivers": drivers[:5],
    }


# --- Hotspots -------------------------------------------------------------------------------

def _actions(by_type: Counter, open_by_type: Counter, high_aqi: bool) -> list[str]:
    if sum(by_type.values()) == 0:
        return [NO_COMPLAINT_ACTION] if high_aqi else [ROUTINE_ACTION]
    order = sorted((t for t in by_type if by_type[t]), key=lambda t: (-open_by_type[t], -by_type[t]))
    return [ACTIONS[t] for t in order]


def hotspots(db: Session) -> dict:
    mode, now, issued_at = _clock(db)
    since = datetime.now(timezone.utc) - timedelta(days=COMPLAINT_DAYS)
    complaints = list(db.scalars(select(Complaint).where(Complaint.created_at >= since)))
    current = latest_readings(db)

    out = []
    for s in _active(db):
        _, rows = latest_forecast(db, s.id)
        future = [r for r in rows if r.target_ts > now]
        reading = current.get(s.id)
        if not future and reading is None:
            continue
        peak = max(future, key=lambda r: r.p50) if future else None
        max_sev = max((r.prob_severe for r in future), default=0.0)
        hours_300 = sum(1 for r in future if r.p50 > 300)

        near = [c for c in complaints if distance_m(s.lat, s.lon, c.lat, c.lon) <= HOTSPOT_RADIUS_M]
        by_type = Counter(c.type for c in near)
        by_status = Counter(c.status for c in near)
        open_near = [c for c in near if c.status in OPEN_STATUSES]
        open_by_type = Counter(c.type for c in open_near)

        peak_p50 = peak.p50 if peak else 0.0
        score = 100 * (
            0.35 * min(peak_p50, 500) / 500
            + 0.35 * max_sev
            + 0.15 * hours_300 / 72
            + 0.15 * min(len(open_near), 10) / 10
        )
        high_aqi = peak_p50 > 300 or max_sev >= 0.5
        out.append({
            "station_id": s.id,
            "name": s.name,
            "lat": s.lat,
            "lon": s.lon,
            "aqi_now": reading.aqi if reading else None,
            "peak_p50": round(peak_p50, 1) if peak else None,
            "peak_time": peak.target_ts if peak else None,
            "peak_category": aqi_category(peak_p50) if peak else None,
            "max_prob_severe": round(max_sev, 3),
            "hours_above_300": hours_300,
            "risk_score": round(score, 1),
            "risk_level": "high" if score >= 60 else "elevated" if score >= 35 else "moderate",
            "complaints": {
                "total": len(near),
                "open": len(open_near),
                "by_type": {t: by_type.get(t, 0) for t in COMPLAINT_TYPES if by_type.get(t)},
                "by_status": {st: by_status.get(st, 0) for st in COMPLAINT_STATUSES if by_status.get(st)},
            },
            "actions": _actions(by_type, open_by_type, high_aqi),
        })
    out.sort(key=lambda h: -h["risk_score"])
    for i, h in enumerate(out, start=1):
        h["rank"] = i
    return {
        "mode": mode,
        "issued_at": issued_at,
        "reference_time": now,
        "radius_m": HOTSPOT_RADIUS_M,
        "complaint_days": COMPLAINT_DAYS,
        "hotspots": out,
    }
