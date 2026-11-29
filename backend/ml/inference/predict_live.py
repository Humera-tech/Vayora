"""Live forecast: issue a 72-hour forecast from live OpenAQ AQI + Open-Meteo forecast weather.

Run from backend/:
    python -m ml.inference.predict_live            # uses ml/data/processed/live_aqi_hourly.parquet
    python -m ml.inference.predict_live --fetch    # run ml.ingest.openaq_live first
    python -m ml.inference.predict_live --no-db    # predict + print only

- issue_time = the latest full IST hour that has live data (never later than now).
- Features are built with ml.features.build_features (make_context + station_rows), on a
  grid from issue - 8 days to issue + 72 h; weather at the target hours comes from the
  Open-Meteo FORECAST API (ml.ingest.open_meteo.fetch_forecast). Then the same steps as
  the replay: P10/P50/P90 from the saved models, calibration scale k, sorted quantiles,
  probabilities from ml.inference.risk (all via ml.inference.predict.forecast_station).
- A station is forecast only if it has >= 24 observed hours in the last 7 days and an
  observation within 3 h of the issue time (that last value is carried forward to the
  issue hour for features only; it is not stored as a reading). Otherwise it is "stale".
- Database: forecasts and readings are replaced for all 10 stations (readings = the last
  7 days of live AQI) and stations.data_status is set to live / stale / no_data.
  Every issue is also APPENDED to forecast_log, and older log rows whose target hour
  now has a reading get actual_aqi filled in (ml.inference.forecast_log).

The replay demo (python -m ml.inference.predict --issue-time ...) still works and sets
data_status back to NULL, i.e. "not live".
"""
import argparse
import json

import numpy as np
import pandas as pd

from ml.features.build_features import WEATHER_VARS, make_context
from ml.inference import forecast_log
from ml.inference.calibration import load_scale
from ml.inference.predict import HISTORY_DAYS, HORIZON_HOURS, _aware, _none, forecast_station, load_models
from ml.ingest import openaq_live
from ml.ingest.open_meteo import fetch_forecast
from ml.stations import STATIONS

MIN_HISTORY_HOURS = 24
MAX_CARRY_HOURS = 3
CONTEXT_DAYS = 8  # >= 72 h of lags/rolling windows before the issue time, with margin


def _load_live() -> tuple[pd.DataFrame, dict]:
    if not openaq_live.OUTPUT.exists():
        raise SystemExit(f"{openaq_live.OUTPUT} not found: run python -m ml.ingest.openaq_live first (or pass --fetch).")
    aqi = pd.read_parquet(openaq_live.OUTPUT)
    try:
        status = json.loads(openaq_live.STATUS_OUTPUT.read_text(encoding="utf-8"))["stations"]
    except (OSError, ValueError, KeyError):
        status = {}
    return aqi, status


def issue_time(aqi: pd.DataFrame, status: dict) -> pd.Timestamp:
    now_ist = pd.Timestamp.now(tz="Asia/Kolkata").tz_localize(None).floor("h")
    live_codes = [c for c, s in status.items() if s.get("status") == "live"] or list(aqi["station_code"].unique())
    pool = aqi[aqi["station_code"].isin(live_codes) & (aqi["ts_ist"] <= now_ist)]
    if pool.empty:
        raise SystemExit("No live AQI data to issue a forecast from.")
    return pd.Timestamp(pool["ts_ist"].max()).floor("h")


def forecast_at(aqi: pd.DataFrame, t: pd.Timestamp, weather: pd.DataFrame | None, models=None, k: float | None = None,
                ingest_status: dict | None = None, verbose: bool = True) -> tuple[dict[str, pd.DataFrame], dict, dict[str, float]]:
    """Forecast every eligible station at issue time t, using only AQI observed at or before t.

    Returns (forecasts by station code, per-station summary, AQI known at t per forecast
    station). `weather=None` fetches the Open-Meteo forecast when a station needs it.
    Shared by the live run and ml.inference.backfill_live.
    """
    ingest_status = ingest_status or {}
    aqi = aqi[aqi["ts_ist"] <= t]
    lo = t - pd.Timedelta(days=HISTORY_DAYS)
    # Decide which stations can be forecast; carry the last value forward to t if needed.
    feature_aqi = [aqi[aqi["ts_ist"] > t - pd.Timedelta(days=CONTEXT_DAYS)][["station_code", "ts_ist", "aqi"]]]
    summary: dict[str, dict] = {}
    known: dict[str, float] = {}
    forecastable = []
    for st in STATIONS:
        obs = aqi[(aqi["station_code"] == st.code) & (aqi["ts_ist"] > lo)]
        ingest = (ingest_status.get(st.code) or {}).get("status")
        info = {"aqi_now": None, "last_ts": None, "status": "no_data", "note": "", "peak_p50": None, "peak_time": None, "max_p_severe": None}
        summary[st.code] = info
        if obs.empty:
            info["note"] = "no OpenAQ data" if ingest != "stale" else "no data in the last 7 days"
            continue
        last = obs.loc[obs["ts_ist"].idxmax()]
        info["aqi_now"], info["last_ts"] = int(last["aqi"]), pd.Timestamp(last["ts_ist"])
        gap_h = (t - info["last_ts"]) / pd.Timedelta(hours=1)
        info["status"] = "stale"
        if len(obs) < MIN_HISTORY_HOURS:
            info["note"] = f"only {len(obs)} h of history (< {MIN_HISTORY_HOURS})"
        elif gap_h > MAX_CARRY_HOURS:
            info["note"] = f"last reading {gap_h:.0f} h before issue"
        else:
            if gap_h > 0:
                feature_aqi.append(pd.DataFrame({"station_code": [st.code], "ts_ist": [t], "aqi": [float(last["aqi"])]}))
                info["note"] = f"latest value carried forward {gap_h:.0f} h"
            info["status"] = "live"
            known[st.code] = float(last["aqi"])
            forecastable.append(st)
            if st.train_only:
                info["note"] = (info["note"] + "; " if info["note"] else "") + "not validated on 2024–25"

    forecasts: dict[str, pd.DataFrame] = {}
    if not forecastable:
        return forecasts, summary, known
    if weather is None:
        if verbose:
            print("Fetching Open-Meteo forecast weather ...")
        weather = fetch_forecast()
        missing = [v for v in WEATHER_VARS if weather[v].isna().all()]
        if missing and verbose:
            print(f"  ! missing in live weather (NaN): {', '.join(missing)}")
    grid = pd.date_range(t - pd.Timedelta(days=CONTEXT_DAYS), t + pd.Timedelta(hours=HORIZON_HOURS), freq="h")
    ctx = make_context(pd.concat(feature_aqi, ignore_index=True), weather, grid)
    models = models if models is not None else load_models()
    k = k if k is not None else load_scale()
    for st in forecastable:
        df = forecast_station(ctx, st, t, models, k)
        forecasts[st.code] = df
        pk = df.loc[df["p50"].idxmax()]
        summary[st.code].update(
            peak_p50=float(pk["p50"]), peak_time=pd.Timestamp(pk["target_ts"]), max_p_severe=float(df["prob_severe"].max())
        )
    ahead = weather[(weather["ts_ist"] > t) & (weather["ts_ist"] <= t + pd.Timedelta(hours=HORIZON_HOURS))]
    have = ahead.dropna(subset=["wind_speed_10m"]).groupby("station_code").size()
    short = {st.code: HORIZON_HOURS - int(have.get(st.code, 0)) for st in forecastable}
    short = {c: n for c, n in short.items() if n > 0}
    if short and verbose:
        print(f"  ! forecast weather missing for some target hours (NaN weather used): {short}")
    return forecasts, summary, known


def run(fetch: bool = False, write: bool = True, verbose: bool = True) -> dict:
    """Full live run. Returns {issued_at, stations: {code: {...summary}}} (used by the scheduler)."""
    if fetch:
        openaq_live.run(verbose=verbose)
    aqi, ingest_status = _load_live()
    t = issue_time(aqi, ingest_status)
    lo = t - pd.Timedelta(days=HISTORY_DAYS)
    if verbose:
        print(f"\nIssue time {t:%Y-%m-%d %H:%M} IST (latest full hour with live data)")
    forecasts, summary, known = forecast_at(aqi, t, None, ingest_status=ingest_status, verbose=verbose)

    if verbose:
        print_summary(summary)
    if write:
        write_db(t, aqi[(aqi["ts_ist"] > lo) & (aqi["ts_ist"] <= t)], forecasts, summary, known, aqi)
    elif verbose:
        print("\n--no-db: database not changed.")
    return {"issued_at": t.isoformat(), "stations": summary}


def print_summary(summary: dict) -> None:
    print(f"\n  {'station':<14}{'AQI now':>8}  {'last reading':<13}{'peak P50':>9}  {'at':<10}{'max P(Sev)':>11}  {'status':<8} note")
    for st in STATIONS:
        s = summary[st.code]
        now = f"{s['aqi_now']}" if s["aqi_now"] is not None else "—"
        last = f"{s['last_ts']:%d %b %H:%M}" if s["last_ts"] is not None else "—"
        peak = f"{s['peak_p50']:.0f}" if s["peak_p50"] is not None else "—"
        at = f"{s['peak_time']:%a %H:%M}" if s["peak_time"] is not None else ""
        sev = f"{s['max_p_severe'] * 100:.0f}%" if s["max_p_severe"] is not None else "—"
        print(f"  {st.name:<14}{now:>8}  {last:<13}{peak:>9}  {at:<10}{sev:>11}  {s['status']:<8} {s['note']}")


def write_db(t: pd.Timestamp, window: pd.DataFrame, forecasts: dict[str, pd.DataFrame], summary: dict,
             known: dict[str, float] | None = None, all_aqi: pd.DataFrame | None = None) -> None:
    """Replace latest forecasts + readings, append this issue to forecast_log, verify older log rows."""
    from sqlalchemy import delete, insert, select

    from app.core.database import SessionLocal
    from app.models.forecast import Forecast
    from app.models.reading import Reading
    from app.models.station import Station

    issued_at = _aware(t)
    with SessionLocal() as db:
        codes = [s.code for s in STATIONS]
        existing = {s.code: s for s in db.scalars(select(Station).where(Station.code.in_(codes)))}
        stations: dict[str, Station] = {}
        for ms in STATIONS:
            st = existing.get(ms.code) or Station(code=ms.code)
            st.name, st.lat, st.lon, st.agency = ms.name, ms.lat, ms.lon, ms.agency
            st.data_status = summary[ms.code]["status"]
            db.add(st)
            stations[ms.code] = st
        db.flush()
        ids = [s.id for s in stations.values()]
        db.execute(delete(Forecast).where(Forecast.station_id.in_(ids)))
        db.execute(delete(Reading).where(Reading.station_id.in_(ids)))

        readings = [
            {"station_id": stations[r.station_code].id, "ts": _aware(r.ts_ist), "aqi": int(round(r.aqi)),
             "pm25": _none(r.pm25), "pm10": _none(r.pm10)}
            for r in window.itertuples(index=False)
            if r.station_code in stations and not np.isnan(r.aqi)
        ]
        rows = [
            {"station_id": stations[code].id, "issued_at": issued_at, "target_ts": _aware(p.target_ts),
             "p10": round(float(p.p10), 1), "p50": round(float(p.p50), 1), "p90": round(float(p.p90), 1),
             "prob_very_poor": round(float(p.prob_very_poor), 3), "prob_severe": round(float(p.prob_severe), 3)}
            for code, df in forecasts.items()
            for p in df.itertuples(index=False)
        ]
        if readings:
            db.execute(insert(Reading), readings)
        if rows:
            db.execute(insert(Forecast), rows)
        logged = forecast_log.append(db, t, forecasts, {c: s.id for c, s in stations.items()}, known or {})
        verified = forecast_log.verify(db, all_aqi if all_aqi is not None else window)
        db.commit()
    counts = {s: sum(1 for v in summary.values() if v["status"] == s) for s in ("live", "stale", "no_data")}
    print(f"\nDatabase updated: {len(rows):,} forecast points, {len(readings):,} readings; "
          f"{counts['live']} live, {counts['stale']} stale, {counts['no_data']} no data.")
    print(f"forecast_log: {logged:,} rows appended for this issue; {verified:,} earlier forecast hours verified.")


def main() -> None:
    parser = argparse.ArgumentParser(description="Issue a live 72-hour forecast and load it into the app DB.")
    parser.add_argument("--fetch", action="store_true", help="fetch fresh OpenAQ data first (ml.ingest.openaq_live)")
    parser.add_argument("--no-db", action="store_true", help="predict and print only; don't touch the database")
    args = parser.parse_args()
    run(fetch=args.fetch, write=not args.no_db)


if __name__ == "__main__":
    main()
