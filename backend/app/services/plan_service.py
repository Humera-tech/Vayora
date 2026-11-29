"""Plan your day: the best (and worst) times for an outdoor activity at one station.

A window of `duration_h` hours is slid hour by hour over the forecast P50, from "now"
(the issue time in a replay, the wall clock in live mode) to now + `hours`. A window
starting at hour t covers the forecast hours t, t+1, ... (30 min uses one hour).
- The 3 best windows: lowest mean P50, not overlapping each other.
- The worst window: highest mean P50 (the one to avoid).
- Kids' play and outdoor events prefer daytime: only windows inside 06:00–20:00 IST are
  considered, unless none exist in the range (then all hours, flagged).
"""
import math
from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import Session

from app.core.aqi import aqi_category
from app.models.station import Station
from app.schemas.forecast import ForecastPoint
from app.services.forecast_service import FORECAST_SPAN, forecast_mode, latest_forecast, readings_between, to_points

IST = timezone(timedelta(hours=5, minutes=30))
HOUR = timedelta(hours=1)
DAY_START_H, DAY_END_H = 6, 20
BEST_COUNT = 3

ACTIVITIES: dict[str, dict] = {
    "walk": {
        "label": "Walk / jog",
        "threshold": 300,
        "daytime": False,
        "advice": "Above AQI 300, move your walk or run indoors. Above 200, keep it short and easy.",
    },
    "commute": {
        "label": "Commute",
        "threshold": 300,
        "daytime": False,
        "advice": "Above AQI 300, wear an N95 and prefer the metro or a closed vehicle with recirculation on.",
    },
    "kids": {
        "label": "Kids outdoor play",
        "threshold": 200,
        "daytime": True,
        "advice": "Keep children indoors when AQI is above 200; children breathe faster and inhale more pollution.",
    },
    "event": {
        "label": "Outdoor event",
        "threshold": 200,
        "daytime": True,
        "advice": "Above AQI 200, consider moving the event indoors or to a cleaner slot; keep masks on hand.",
    },
}


def reference_time(issued_at: datetime | None, actuals: list) -> tuple[str, datetime]:
    """(mode, "now"): the issue time in a replay, otherwise the later of now and issue."""
    mode = forecast_mode(issued_at, actuals)
    now = datetime.now(timezone.utc)
    if issued_at is None:
        return mode, now
    return mode, issued_at if mode == "replay" else max(issued_at, now)


def _in_daytime(start: datetime, end: datetime) -> bool:
    """Window lies inside 06:00–20:00 IST of the day it starts."""
    s = start.astimezone(IST)
    return s.hour >= DAY_START_H and end.astimezone(IST) <= s.replace(hour=DAY_END_H, minute=0, second=0, microsecond=0)


def _window(points: list[ForecastPoint], i: int, k: int, duration: timedelta) -> dict:
    chunk = points[i : i + k]
    mean = sum(p.p50 for p in chunk) / len(chunk)
    return {
        "start": chunk[0].target_ts,
        "end": chunk[0].target_ts + duration,
        "mean_aqi": round(mean, 1),
        "category": aqi_category(mean),
        "max_prob_very_poor": round(max(p.prob_very_poor for p in chunk), 3),
        "max_prob_severe": round(max(p.prob_severe for p in chunk), 3),
    }


def _contiguous(points: list[ForecastPoint], i: int, k: int) -> bool:
    chunk = points[i : i + k]
    return len(chunk) == k and all(b.target_ts - a.target_ts == HOUR for a, b in zip(chunk, chunk[1:]))


def best_times(db: Session, station: Station, duration_h: float, hours: int, activity: str) -> dict:
    cfg = ACTIVITIES[activity]
    issued_at, rows = latest_forecast(db, station.id)
    actuals = readings_between(db, station.id, issued_at, issued_at + FORECAST_SPAN, include_start=False) if issued_at else []
    mode, now = reference_time(issued_at, actuals)
    points = [p for p in to_points(rows) if now <= p.target_ts <= now + timedelta(hours=hours)]

    duration = timedelta(minutes=round(duration_h * 60))
    k = max(1, math.ceil(duration_h))
    candidates = [_window(points, i, k, duration) for i in range(len(points)) if _contiguous(points, i, k)]

    daytime_fallback = False
    if cfg["daytime"]:
        day = [w for w in candidates if _in_daytime(w["start"], w["end"])]
        if day:
            candidates = day
        else:
            daytime_fallback = bool(candidates)

    best: list[dict] = []
    for w in sorted(candidates, key=lambda w: (w["mean_aqi"], w["start"])):
        if all(w["end"] <= b["start"] or w["start"] >= b["end"] for b in best):
            best.append(w)
        if len(best) == BEST_COUNT:
            break
    worst = max(candidates, key=lambda w: (w["mean_aqi"], -w["start"].timestamp())) if candidates else None
    if worst is not None and best and worst["start"] == best[0]["start"]:
        worst = None  # flat forecast: nothing meaningfully worse to avoid

    threshold = cfg["threshold"]
    for w in best + ([worst] if worst else []):
        w["ok"] = w["mean_aqi"] <= threshold
    return {
        "station": {"id": station.id, "name": station.name},
        "issued_at": issued_at,
        "mode": mode,
        "reference_time": now,
        "activity": activity,
        "activity_label": cfg["label"],
        "duration_h": duration_h,
        "hours": hours,
        "threshold": threshold,
        "advice": cfg["advice"],
        "daytime_only": cfg["daytime"] and not daytime_fallback,
        "daytime_fallback": daytime_fallback,
        "best": best,
        "worst": worst,
        "points": points,
    }
