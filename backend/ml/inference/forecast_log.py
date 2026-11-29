"""forecast_log helpers: append live forecasts and fill in actual AQI once it is known.

- append(): one row per (station, issued_at, target_ts); re-running the same issue is a
  no-op (ON CONFLICT DO NOTHING), so backfills and retries never duplicate rows.
- verify(): for rows without actual_aqi whose target hour now has a live reading,
  set actual_aqi + verified_at. Called after every live ingest and inside predict_live.

Imports the app DB lazily, like ml.inference.predict.write_db.
"""
from datetime import datetime, timezone

import pandas as pd

IST = "Asia/Kolkata"
CHUNK = 5000


def _aware(ts) -> datetime:
    return pd.Timestamp(ts).tz_localize(IST).to_pydatetime()


def _key(ts: datetime) -> int:
    return int(ts.timestamp())


def append(db, issued_at: pd.Timestamp, forecasts: dict[str, pd.DataFrame], station_ids: dict[str, int],
           aqi_at_issue: dict[str, float]) -> int:
    """Insert one issue's forecasts; returns the number of rows offered (existing ones are skipped)."""
    from sqlalchemy.dialects.postgresql import insert

    from app.models.forecast_log import ForecastLog

    issued = _aware(issued_at)
    rows = [
        {
            "station_id": station_ids[code],
            "issued_at": issued,
            "target_ts": _aware(p.target_ts),
            "horizon_h": int(p.horizon),
            "p10": round(float(p.p10), 1),
            "p50": round(float(p.p50), 1),
            "p90": round(float(p.p90), 1),
            "prob_very_poor": round(float(p.prob_very_poor), 3),
            "prob_severe": round(float(p.prob_severe), 3),
            "aqi_at_issue": aqi_at_issue.get(code),
        }
        for code, df in forecasts.items()
        for p in df.itertuples(index=False)
    ]
    for i in range(0, len(rows), CHUNK):
        stmt = insert(ForecastLog).values(rows[i : i + CHUNK])
        db.execute(stmt.on_conflict_do_nothing(constraint="uq_forecast_log_station_issue_target"))
    return len(rows)


def verify(db, aqi: pd.DataFrame) -> int:
    """Fill actual_aqi from a live AQI frame (station_code, ts_ist naive IST, aqi). Returns rows updated."""
    from sqlalchemy import select, update

    from app.models.forecast_log import ForecastLog
    from app.models.station import Station

    if aqi.empty:
        return 0
    ids = {s.code: s.id for s in db.scalars(select(Station))}
    lookup = {
        (ids[r.station_code], _key(_aware(r.ts_ist))): int(round(r.aqi))
        for r in aqi.itertuples(index=False)
        if r.station_code in ids and pd.notna(r.aqi)
    }
    if not lookup:
        return 0
    lo, hi = _aware(aqi["ts_ist"].min()), _aware(aqi["ts_ist"].max())
    pending = db.execute(
        select(ForecastLog.id, ForecastLog.station_id, ForecastLog.target_ts).where(
            ForecastLog.actual_aqi.is_(None), ForecastLog.target_ts >= lo, ForecastLog.target_ts <= hi
        )
    ).all()
    now = datetime.now(timezone.utc)
    updates = [
        {"id": row.id, "actual_aqi": lookup[k], "verified_at": now}
        for row in pending
        if (k := (row.station_id, _key(row.target_ts))) in lookup
    ]
    for i in range(0, len(updates), CHUNK):
        db.execute(update(ForecastLog), updates[i : i + CHUNK])
    return len(updates)


def verify_from_live_file(verbose: bool = True) -> int:
    """Open a session and verify against ml/data/processed/live_aqi_hourly.parquet."""
    from app.core.database import SessionLocal
    from ml.ingest.openaq_live import OUTPUT

    if not OUTPUT.exists():
        return 0
    aqi = pd.read_parquet(OUTPUT, columns=["station_code", "ts_ist", "aqi"])
    with SessionLocal() as db:
        n = verify(db, aqi)
        db.commit()
    if verbose:
        print(f"forecast_log: {n:,} forecast hours verified against live readings.")
    return n
