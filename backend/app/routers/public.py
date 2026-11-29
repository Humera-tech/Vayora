"""Router: PUBLIC read-only endpoints for the landing page (no login), mounted under /api.

GET /public/stations-ticker   station name + current AQI + category (nothing else)
GET /public/model-summary     headline test metrics of the forecast model
GET /public/landing           everything the landing page shows, in one cached payload

Nothing here exposes personal data: only station names, AQI values, forecasts and
aggregate model metrics.
"""
import time
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from threading import Lock
from typing import Literal

from fastapi import APIRouter, Response
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.aqi import SEVERE_THRESHOLD, aqi_category
from app.core.deps import DbSession
from app.models.reading import Reading
from app.models.station import INACTIVE_STATUSES, Station
from app.routers.model import ARTIFACTS, _read, headline_metrics
from app.schemas.forecast import RiskWindow
from app.services.forecast_service import (
    FORECAST_SPAN,
    build_summary,
    forecast_mode,
    latest_forecast,
    latest_readings,
    readings_between,
    to_points,
)

router = APIRouter(prefix="/public", tags=["public"])

CACHE = "public, max-age=300"
IST = timezone(timedelta(hours=5, minutes=30))  # fixed offset: no tzdata needed on Windows


class TickerItem(BaseModel):
    name: str
    aqi: int | None
    category: str | None


class ModelSummary(BaseModel):
    available: bool
    test_period: str = "Winter 2024–25 (Oct 2024–Feb 2025)"
    mae: float | None = None
    persistence_mae: float | None = None
    skill_vs_persistence: float | None = None
    severe_hit_rate: float | None = None
    coverage_p10_p90: float | None = None  # calibrated when available


@router.get("/stations-ticker", response_model=list[TickerItem])
def stations_ticker(db: DbSession, response: Response) -> list[TickerItem]:
    response.headers["Cache-Control"] = CACHE
    latest = latest_readings(db)  # "current" respects replay mode
    out = []
    for s in db.scalars(select(Station).order_by(Station.name)):
        r = latest.get(s.id)
        out.append(TickerItem(name=s.name, aqi=r.aqi if r else None, category=aqi_category(r.aqi) if r else None))
    return out


@router.get("/model-summary", response_model=ModelSummary)
def model_summary(response: Response) -> ModelSummary:
    response.headers["Cache-Control"] = CACHE
    test, calibrated = headline_metrics()
    if test is None:
        return ModelSummary(available=False)
    return ModelSummary(
        available=True,
        mae=test.mae,
        persistence_mae=test.persistence_mae,
        skill_vs_persistence=test.skill_vs_persistence,
        severe_hit_rate=test.severe_hit_rate,
        coverage_p10_p90=calibrated if calibrated is not None else test.coverage_p10_p90,
    )


# --- /public/landing ------------------------------------------------------------------

LANDING_TTL_S = 300
FEATURED_MAX = 6
SPREAD_LOOKBACK = timedelta(days=7)
SPREAD_PICKS = 5


class LandingStation(BaseModel):
    name: str
    aqi: int
    category: str


class FeaturedStation(BaseModel):
    name: str
    aqi: int | None
    category: str | None
    sparkline_p50: list[int]  # 72 hourly values from the latest issue
    p10: list[int]
    p90: list[int]
    risk_category: str | None  # "Severe" | "Very Poor" | None
    risk_probability: float | None
    risk_text: str  # "87% chance of Severe · Fri 23:00–02:00"
    risk_start_h: int | None  # risk window as indices into the arrays (end exclusive)
    risk_end_h: int | None


class SpreadSnapshot(BaseModel):
    """One real hour where stations disagreed the most (for "one number lies")."""
    ts: datetime
    city_aqi: int  # mean across reporting stations
    stations: list[LandingStation]  # up to 5, from cleanest to worst


class ReplayStory(BaseModel):
    """A replayed forecast next to what actually happened (replay mode only)."""
    name: str
    issued_at: datetime
    aqi_now: int | None
    category_now: str | None
    prob_severe: float  # highest hourly P(Severe) in the issue
    peak_actual: int
    peak_actual_ts: datetime
    hours_to_peak: int
    p10: list[int]
    p50: list[int]
    p90: list[int]
    actual: list[int | None]  # aligned to the forecast hours


class LandingMetrics(BaseModel):
    test_mae: float | None = None
    persistence_mae: float | None = None
    skill_pct: float | None = None
    severe_hit_rate: float | None = None
    false_alarm_rate: float | None = None
    persistence_false_alarm_rate: float | None = None
    coverage: float | None = None  # calibrated P10–P90 coverage when available


class LandingOut(BaseModel):
    stations: list[LandingStation]
    featured: list[FeaturedStation]
    mode: Literal["live", "replay"]
    issued_at: datetime | None
    spread: SpreadSnapshot | None
    story: ReplayStory | None
    metrics: LandingMetrics | None


_cache_lock = Lock()
_cache: dict = {"at": 0.0, "data": None}


@router.get("/landing", response_model=LandingOut)
def landing(db: DbSession, response: Response) -> LandingOut:
    """Cached in-process for 5 minutes, so heavy landing traffic costs one DB pass."""
    response.headers["Cache-Control"] = CACHE
    now = time.monotonic()
    with _cache_lock:
        if _cache["data"] is not None and now - _cache["at"] < LANDING_TTL_S:
            return _cache["data"]
    data = _build_landing(db)
    with _cache_lock:
        _cache.update(at=now, data=data)
    return data


def _build_landing(db: Session) -> LandingOut:
    stations = list(db.scalars(select(Station).order_by(Station.name)))
    latest = latest_readings(db)

    current = [
        LandingStation(name=s.name, aqi=r.aqi, category=aqi_category(r.aqi))
        for s in stations
        if s.data_status not in INACTIVE_STATUSES and (r := latest.get(s.id)) is not None
    ]

    featured: list[tuple[float, FeaturedStation]] = []
    stories: list[ReplayStory] = []
    modes: set[str] = set()
    issue_times: list[datetime] = []
    for s in stations:
        if s.data_status in INACTIVE_STATUSES:
            continue
        issued_at, rows = latest_forecast(db, s.id)
        if issued_at is None or not rows:
            continue
        issue_times.append(issued_at)
        reading = latest.get(s.id)
        points = to_points(rows)
        summary = build_summary(points, reading.aqi if reading else None)
        actuals = readings_between(db, s.id, issued_at, issued_at + FORECAST_SPAN, include_start=False)
        mode = forecast_mode(issued_at, actuals)
        modes.add(mode)
        max_severe = max(p.prob_severe for p in points)
        risk = summary.risk_window
        featured.append((
            max_severe,
            FeaturedStation(
                name=s.name,
                aqi=reading.aqi if reading else None,
                category=aqi_category(reading.aqi) if reading else None,
                sparkline_p50=[round(p.p50) for p in points],
                p10=[round(p.p10) for p in points],
                p90=[round(p.p90) for p in points],
                risk_category=risk.category if risk else None,
                risk_probability=risk.probability if risk else None,
                risk_text=_risk_text(risk),
                risk_start_h=_hour_index(points[0].target_ts, risk.start) if risk else None,
                risk_end_h=_hour_index(points[0].target_ts, risk.end) if risk else None,
            ),
        ))
        if mode == "replay" and actuals:
            story = _story(s.name, issued_at, reading, points, actuals, max_severe)
            if story is not None:
                stories.append(story)

    featured.sort(key=lambda t: -t[0])
    stories.sort(key=lambda st: -st.prob_severe)
    return LandingOut(
        stations=current,
        featured=[f for _, f in featured[:FEATURED_MAX]],
        mode="replay" if "replay" in modes else "live",
        issued_at=max(issue_times) if issue_times else None,
        spread=_spread(db, {s.id: s.name for s in stations}, max(issue_times) if issue_times else None),
        story=stories[0] if stories else None,
        metrics=_metrics(),
    )


def _hour_index(first: datetime, ts: datetime) -> int:
    return round((ts - first).total_seconds() / 3600)


def _risk_text(risk: RiskWindow | None) -> str:
    if risk is None:
        return "No severe risk in the next 72h"
    start, end = risk.start.astimezone(IST), risk.end.astimezone(IST)
    label = "Severe" if risk.category == "Severe" else "Very Poor or worse"
    span = f"{start:%a %H:%M}–{end:%H:%M}" if end - start <= timedelta(hours=24) else f"{start:%a %H:%M} – {end:%a %H:%M}"
    return f"{round(risk.probability * 100)}% chance of {label} · {span}"


def _story(name, issued_at, reading, points, actuals, max_severe) -> ReplayStory | None:
    peak = max(actuals, key=lambda r: r.aqi)
    if peak.aqi <= SEVERE_THRESHOLD or max_severe < 0.5:
        return None
    by_ts = {r.ts: r.aqi for r in actuals}
    return ReplayStory(
        name=name,
        issued_at=issued_at,
        aqi_now=reading.aqi if reading else None,
        category_now=aqi_category(reading.aqi) if reading else None,
        prob_severe=round(max_severe, 3),
        peak_actual=peak.aqi,
        peak_actual_ts=peak.ts,
        hours_to_peak=round((peak.ts - issued_at).total_seconds() / 3600),
        p10=[round(p.p10) for p in points],
        p50=[round(p.p50) for p in points],
        p90=[round(p.p90) for p in points],
        actual=[by_ts.get(p.target_ts) for p in points],
    )


def _spread(db: Session, names: dict[int, str], anchor: datetime | None) -> SpreadSnapshot | None:
    """The hour in the week up to "now" with the widest gap between stations."""
    if anchor is None:
        anchor = db.scalar(select(func.max(Reading.ts)))
        if anchor is None:
            return None
    rows = db.execute(
        select(Reading.ts, Reading.station_id, Reading.aqi).where(
            Reading.ts > anchor - SPREAD_LOOKBACK, Reading.ts <= anchor
        )
    )
    by_hour: dict[datetime, dict[int, int]] = defaultdict(dict)
    for ts, station_id, aqi in rows:
        by_hour[ts][station_id] = aqi
    quorum = max(SPREAD_PICKS, round(len(names) * 0.6))
    candidates = [(max(v.values()) - min(v.values()), ts, v) for ts, v in by_hour.items() if len(v) >= quorum]
    if not candidates:
        return None
    _, ts, values = max(candidates, key=lambda c: (c[0], c[1]))
    ordered = sorted(values.items(), key=lambda kv: kv[1])
    n = len(ordered)
    picks = sorted({round(i * (n - 1) / (SPREAD_PICKS - 1)) for i in range(SPREAD_PICKS)})
    return SpreadSnapshot(
        ts=ts,
        city_aqi=round(sum(values.values()) / n),
        stations=[
            LandingStation(name=names.get(sid, "Station"), aqi=aqi, category=aqi_category(aqi))
            for sid, aqi in (ordered[i] for i in picks)
        ],
    )


def _metrics() -> LandingMetrics | None:
    test, calibrated = headline_metrics()
    if test is None:
        return None
    raw = _read(ARTIFACTS / "metrics.json") or {}
    persistence = (((raw.get("results") or {}).get("test") or {}).get("overall_core") or {}).get("persistence") or {}
    return LandingMetrics(
        test_mae=test.mae,
        persistence_mae=test.persistence_mae,
        skill_pct=test.skill_vs_persistence,
        severe_hit_rate=test.severe_hit_rate,
        false_alarm_rate=test.false_alarm_rate,
        persistence_false_alarm_rate=persistence.get("false_alarm_rate"),
        coverage=calibrated if calibrated is not None else test.coverage_p10_p90,
    )
