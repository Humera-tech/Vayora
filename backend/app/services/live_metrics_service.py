"""Live performance from forecast_log: how the live forecasts did once reality arrived.

The window is the `days` before the latest verified target hour (not "now"), so the
numbers stay meaningful if the pipeline pauses. Aggregates run in SQL.
- MAE: |P50 - actual|. Persistence: |AQI at issue time - actual| on the same rows.
- Skill %: (persistence MAE - MAE) / persistence MAE x 100.
- Coverage: share of actuals inside P10–P90.
- Severe: warned = P(Severe) >= 0.5 (as in training/evaluation), event = actual > 400;
  hits, misses, false alarms, hit rate, false-alarm ratio (false alarms / warnings).
"""
from datetime import datetime, timedelta

from sqlalchemy import and_, case, func, select
from sqlalchemy.orm import Session

from app.models.forecast_log import ForecastLog as FL
from app.models.station import Station

SEVERE_PROB = 0.5
SEVERE_AQI = 400
BLOCKS = ("1-24h", "25-48h", "49-72h")


def _aggregates():
    err = func.abs(FL.p50 - FL.actual_aqi)
    pers = func.abs(FL.aqi_at_issue - FL.actual_aqi)
    inside = case((and_(FL.actual_aqi >= FL.p10, FL.actual_aqi <= FL.p90), 1.0), else_=0.0)
    warned = FL.prob_severe >= SEVERE_PROB
    severe = FL.actual_aqi > SEVERE_AQI
    one = lambda cond: func.sum(case((cond, 1), else_=0))  # noqa: E731
    return [
        func.count().label("n"),
        func.avg(err).label("mae"),
        func.avg(pers).label("pers"),
        func.avg(inside).label("coverage"),
        one(and_(warned, severe)).label("hits"),
        one(and_(~warned, severe)).label("misses"),
        one(and_(warned, ~severe)).label("false_alarms"),
    ]


def _metrics(row) -> dict:
    n = int(row.n or 0)
    mae = float(row.mae) if row.mae is not None else None
    pers = float(row.pers) if row.pers is not None else None
    hits, misses, fa = int(row.hits or 0), int(row.misses or 0), int(row.false_alarms or 0)
    return {
        "verified": n,
        "mae": round(mae, 1) if mae is not None else None,
        "persistence_mae": round(pers, 1) if pers is not None else None,
        "skill_pct": round((pers - mae) / pers * 100, 1) if mae is not None and pers else None,
        "coverage": round(float(row.coverage), 3) if row.coverage is not None else None,
        "severe_hits": hits,
        "severe_misses": misses,
        "false_alarms": fa,
        "severe_hit_rate": round(hits / (hits + misses), 3) if hits + misses else None,
        "false_alarm_rate": round(fa / (hits + fa), 3) if hits + fa else None,
    }


def live_metrics(db: Session, days: int) -> dict:
    logged = db.scalar(select(func.count()).select_from(FL)) or 0
    latest_issue = db.scalar(select(func.max(FL.issued_at)))
    end = db.scalar(select(func.max(FL.target_ts)).where(FL.actual_aqi.is_not(None)))
    base = {"days": days, "logged": int(logged), "latest_issue": latest_issue, "window_start": None, "window_end": end}
    if end is None:
        return {**base, "issues": 0, "overall": _metrics(_empty()), "by_horizon": [], "by_station": []}
    start = end - timedelta(days=days)
    where = (FL.actual_aqi.is_not(None), FL.target_ts > start, FL.target_ts <= end)

    overall = db.execute(select(*_aggregates()).where(*where)).one()
    issues = db.scalar(select(func.count(func.distinct(FL.issued_at))).where(*where)) or 0

    block = case((FL.horizon_h <= 24, BLOCKS[0]), (FL.horizon_h <= 48, BLOCKS[1]), else_=BLOCKS[2]).label("block")
    by_block = {r.block: r for r in db.execute(select(block, *_aggregates()).where(*where).group_by(block))}

    station_rows = db.execute(
        select(FL.station_id, Station.name, *_aggregates())
        .join(Station, Station.id == FL.station_id)
        .where(*where)
        .group_by(FL.station_id, Station.name)
        .order_by(Station.name)
    ).all()

    return {
        **base,
        "window_start": start,
        "issues": int(issues),
        "overall": _metrics(overall),
        "by_horizon": [{"block": b, **_metrics(by_block[b])} for b in BLOCKS if b in by_block],
        "by_station": [{"station_id": r.station_id, "name": r.name, **_metrics(r)} for r in station_rows],
    }


class _empty:  # a zero row for _metrics
    n = 0
    mae = pers = coverage = None
    hits = misses = false_alarms = 0


def live_series(db: Session, station_id: int, lead_h: int, days: int = 7) -> dict:
    """The forecast issued lead_h hours before each target hour vs the actual, last `days`."""
    last_issue: datetime | None = db.scalar(select(func.max(FL.issued_at)).where(FL.station_id == station_id))
    if last_issue is None:
        return {"lead_h": lead_h, "window_start": None, "window_end": None, "points": [], "verified": 0, "mae": None}
    end = last_issue + timedelta(hours=lead_h)
    start = end - timedelta(days=days)
    rows = db.execute(
        select(FL.issued_at, FL.target_ts, FL.p10, FL.p50, FL.p90, FL.actual_aqi)
        .where(FL.station_id == station_id, FL.horizon_h == lead_h, FL.target_ts > start, FL.target_ts <= end)
        .order_by(FL.target_ts)
    ).all()
    verified = [r for r in rows if r.actual_aqi is not None]
    mae = sum(abs(r.p50 - r.actual_aqi) for r in verified) / len(verified) if verified else None
    return {
        "lead_h": lead_h,
        "window_start": start,
        "window_end": end,
        "points": [
            {"issued_at": r.issued_at, "target_ts": r.target_ts, "p10": r.p10, "p50": r.p50, "p90": r.p90, "actual": r.actual_aqi}
            for r in rows
        ],
        "verified": len(verified),
        "mae": round(mae, 1) if mae is not None else None,
    }
