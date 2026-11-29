"""Backfill forecast_log: re-create past live forecasts from the cached live data.

Run from backend/ (after python -m ml.ingest.openaq_live, and predict_live once):
    python -m ml.inference.backfill_live --hours 48            # hourly issues over the last 48 h
    python -m ml.inference.backfill_live --hours 72 --step 3   # every 3 h

For each past issue time t (hourly, from t_latest - hours up to just before t_latest):
- AQI: only readings at or before t from ml/data/processed/live_aqi_hourly.parquet, with
  exactly the live rules (ml.inference.predict_live.forecast_at: >= 24 h history, a
  reading within 3 h, same features, models, calibration and probabilities).
- Weather: Open-Meteo's forecast API with past_days, i.e. its best estimate of the past
  hours rather than the forecast that existed at t. Backfilled accuracy is therefore a
  little optimistic; forecasts logged by the hourly job from now on use true forecasts.
Rows are appended to forecast_log (existing issues are skipped), then verified against
the live readings. The `forecasts` table (latest only) is not touched.
"""
import argparse
import math

import pandas as pd

from ml.inference import forecast_log
from ml.inference.calibration import load_scale
from ml.inference.predict import load_models
from ml.inference.predict_live import _load_live, forecast_at, issue_time
from ml.ingest.open_meteo import fetch_forecast

MAX_PAST_DAYS = 92  # Open-Meteo limit


def main() -> None:
    parser = argparse.ArgumentParser(description="Re-create past live forecasts into forecast_log.")
    parser.add_argument("--hours", type=int, default=48, help="how far back to issue forecasts (default 48)")
    parser.add_argument("--step", type=int, default=1, help="hours between issue times (default 1)")
    args = parser.parse_args()
    if args.hours < 1 or args.step < 1:
        parser.error("--hours and --step must be >= 1")

    from sqlalchemy import select

    from app.core.database import SessionLocal
    from app.models.station import Station

    aqi, status = _load_live()
    t_latest = issue_time(aqi, status)
    times = [t_latest - pd.Timedelta(hours=h) for h in range(args.hours, 0, -args.step)]
    print(f"Backfilling {len(times)} issue times: {times[0]:%d %b %H:%M} → {times[-1]:%d %b %H:%M} IST")

    past_days = min(MAX_PAST_DAYS, math.ceil(args.hours / 24) + 3)
    print(f"Fetching Open-Meteo weather (past {past_days} days + 5 days ahead) ...")
    weather = fetch_forecast(past_days=past_days, save=False)
    models, k = load_models(), load_scale()

    total = 0
    with SessionLocal() as db:
        ids = {s.code: s.id for s in db.scalars(select(Station))}
        for t in times:
            forecasts, summary, known = forecast_at(aqi, t, weather, models, k, verbose=False)
            forecasts = {c: df for c, df in forecasts.items() if c in ids}
            if not forecasts:
                print(f"  {t:%d %b %H:%M}  no station eligible")
                continue
            n = forecast_log.append(db, t, forecasts, ids, known)
            db.commit()
            total += n
            live = sum(1 for v in summary.values() if v["status"] == "live")
            print(f"  {t:%d %b %H:%M}  {live} stations · {n:,} forecast hours")
        verified = forecast_log.verify(db, aqi)
        db.commit()
    print(f"\nforecast_log: {total:,} rows offered (existing issues skipped); {verified:,} forecast hours verified.")
    print("Note: backfilled issues use Open-Meteo's past-days weather, so their accuracy is slightly optimistic.")


if __name__ == "__main__":
    main()
