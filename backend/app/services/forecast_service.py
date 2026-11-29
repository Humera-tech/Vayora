"""Read-side helpers for stations, readings and forecasts (used by the routers).

Nothing here is mock-specific: the mock seed and the ML replay/live pipeline write the
same tables.

"Current" means as of the station's latest forecast issue: the latest reading at or
before issued_at (or simply the latest reading if the station has no forecast). In a
replay, readings also exist after issued_at; those are the "actuals".
"""
from collections.abc import Sequence
from datetime import datetime, timedelta

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.aqi import aqi_category, aqi_color, category_rank
from app.models.forecast import Forecast
from app.models.reading import Reading
from app.models.station import Station
from app.schemas.forecast import ForecastPoint, ForecastSummary, RiskWindow
from app.schemas.station import StationOut

RISK_PROBABILITY = 0.5
HOUR = timedelta(hours=1)
FORECAST_SPAN = timedelta(hours=72)
# Readings more than this long after issued_at mean the forecast is being replayed
# against known outcomes (a live forecaster re-issues hourly).
REPLAY_AFTER = timedelta(hours=3)


def latest_readings(db: Session, station_ids: Sequence[int] | None = None) -> dict[int, Reading]:
    """Most recent reading per station at or before its latest forecast issue time."""
    issues = (
        select(Forecast.station_id, func.max(Forecast.issued_at).label("issued_at"))
        .group_by(Forecast.station_id)
        .subquery()
    )
    latest = (
        select(Reading.station_id, func.max(Reading.ts).label("ts"))
        .outerjoin(issues, issues.c.station_id == Reading.station_id)
        .where(or_(issues.c.issued_at.is_(None), Reading.ts <= issues.c.issued_at))
        .group_by(Reading.station_id)
    )
    if station_ids is not None:
        latest = latest.where(Reading.station_id.in_(station_ids))
    sub = latest.subquery()
    rows = db.scalars(
        select(Reading).join(sub, (Reading.station_id == sub.c.station_id) & (Reading.ts == sub.c.ts))
    )
    return {r.station_id: r for r in rows}


def station_out(station: Station, reading: Reading | None) -> StationOut:
    return StationOut(
        id=station.id,
        code=station.code,
        name=station.name,
        lat=station.lat,
        lon=station.lon,
        agency=station.agency,
        latest_aqi=reading.aqi if reading else None,
        latest_ts=reading.ts if reading else None,
        category=aqi_category(reading.aqi) if reading else None,
        color=aqi_color(reading.aqi) if reading else None,
        data_status=station.data_status,
    )


def latest_forecast(db: Session, station_id: int) -> tuple[datetime | None, list[Forecast]]:
    """Rows of the most recent forecast issue for a station, ordered by target time."""
    issued_at = latest_issue_time(db, station_id)
    if issued_at is None:
        return None, []
    rows = db.scalars(
        select(Forecast)
        .where(Forecast.station_id == station_id, Forecast.issued_at == issued_at)
        .order_by(Forecast.target_ts)
    )
    return issued_at, list(rows)


def latest_issue_time(db: Session, station_id: int) -> datetime | None:
    return db.scalar(select(func.max(Forecast.issued_at)).where(Forecast.station_id == station_id))


def readings_between(db: Session, station_id: int, start: datetime, end: datetime, *, include_start: bool) -> list[Reading]:
    """Readings in [start, end] (or (start, end] when include_start is False), oldest first."""
    lower = Reading.ts >= start if include_start else Reading.ts > start
    return list(
        db.scalars(
            select(Reading).where(Reading.station_id == station_id, lower, Reading.ts <= end).order_by(Reading.ts)
        )
    )


def forecast_mode(issued_at: datetime | None, actuals: Sequence[Reading]) -> str:
    if issued_at is not None and actuals and actuals[-1].ts > issued_at + REPLAY_AFTER:
        return "replay"
    return "live"


def to_points(rows: Sequence[Forecast]) -> list[ForecastPoint]:
    return [
        ForecastPoint(
            target_ts=r.target_ts,
            p10=r.p10,
            p50=r.p50,
            p90=r.p90,
            category=aqi_category(r.p50),
            prob_very_poor=r.prob_very_poor,
            prob_severe=r.prob_severe,
        )
        for r in rows
    ]


def _first_risk_window(points: Sequence[ForecastPoint], attr: str, category: str) -> RiskWindow | None:
    """Earliest run of consecutive hours where the probability is at least RISK_PROBABILITY."""
    run: list[ForecastPoint] = []
    for p in points:
        hit = getattr(p, attr) >= RISK_PROBABILITY
        if hit and (not run or p.target_ts - run[-1].target_ts <= HOUR):
            run.append(p)
        elif run:
            break
    if not run:
        return None
    return RiskWindow(
        start=run[0].target_ts,
        end=run[-1].target_ts + HOUR,
        category=category,
        probability=round(max(getattr(p, attr) for p in run), 3),
    )


def build_summary(points: Sequence[ForecastPoint], current_aqi: int | None) -> ForecastSummary:
    if not points:
        return ForecastSummary(
            current_aqi=current_aqi, peak_aqi=None, peak_time=None, worst_category=None, risk_window=None
        )
    peak = max(points, key=lambda p: p.p50)
    worst = max((p.category for p in points), key=category_rank)
    # Severe outranks "Very Poor or worse"; only fall back to the latter if no Severe window.
    risk = _first_risk_window(points, "prob_severe", "Severe") or _first_risk_window(
        points, "prob_very_poor", "Very Poor"
    )
    return ForecastSummary(
        current_aqi=current_aqi,
        peak_aqi=peak.p50,
        peak_time=peak.target_ts,
        worst_category=worst,
        risk_window=risk,
    )
