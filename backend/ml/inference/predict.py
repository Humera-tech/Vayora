"""Replay demo: issue a real 72-hour forecast at a past time and load it into the app DB.

Run from backend/:
    python -m ml.inference.predict                               # auto-pick an episode
    python -m ml.inference.predict --issue-time "2025-11-12 06:00"  # IST
    python -m ml.inference.predict --no-db                       # predict + print only

- Auto-pick: the issue time in Oct–Dec 2025 whose next 72 h have the highest mean actual
  AQI across the core stations (needs >= 80% of those station-hours observed).
- For each station with 2024–25 data (Punjabi Bagh is skipped), features are built
  exactly as in ml.features.build_features, for every horizon 1..72. P10/P50/P90 come
  from the saved LightGBM models, then the calibration scale k is applied and the
  quantiles are sorted. Probabilities come from ml.inference.risk.
- Database (DATABASE_URL from backend/.env): for all 10 stations, existing forecasts and
  readings are deleted. The 9 stations then get the new forecast (issued_at = issue time)
  and their REAL hourly AQI from issue - 7 days through issue + 72 h, so the app can
  show forecast vs reality. Punjabi Bagh is left with no data ("No recent data").

Note: weather at the target hours comes from the Open-Meteo archive, i.e. a perfect
weather forecast, so replay accuracy is somewhat optimistic compared with live use.
"""
import argparse
import json
from datetime import datetime

import joblib
import numpy as np
import pandas as pd

from ml.features.build_features import FEATURES, FeatureContext, finalize, load_context, station_rows
from ml.inference.calibration import load_scale, widen
from ml.inference.risk import prob_severe, prob_very_poor
from ml.stations import ML_DIR, PROCESSED_DIR, STATIONS, MlStation
from ml.training.train import QUANTILES, predict_quantiles

ARTIFACTS = ML_DIR / "artifacts"
HORIZON_HOURS = 72
HISTORY_DAYS = 7
IST = "Asia/Kolkata"
AUTO_START, AUTO_END = pd.Timestamp("2025-10-01 00:00"), pd.Timestamp("2025-12-31 23:00")
AUTO_MIN_COVERAGE = 0.8

RECENT = [s for s in STATIONS if s.recent_file]
CORE = [s.code for s in RECENT if not s.low_confidence]


# --- Issue time -----------------------------------------------------------------

def pick_issue_time(ctx: FeatureContext) -> pd.Timestamp:
    core = ctx.wide[CORE]
    city = core.mean(axis=1, skipna=True)
    present = core.notna().sum(axis=1)
    # Value at t = statistic over t+1 .. t+72.
    fwd_mean = city.rolling(HORIZON_HOURS, min_periods=1).mean().shift(-HORIZON_HOURS)
    fwd_cov = present.rolling(HORIZON_HOURS).sum().shift(-HORIZON_HOURS) / (HORIZON_HOURS * len(CORE))
    now_cov = present / len(CORE)
    ok = (
        (ctx.grid >= AUTO_START)
        & (ctx.grid <= AUTO_END - pd.Timedelta(hours=HORIZON_HOURS))
        & (fwd_cov >= AUTO_MIN_COVERAGE).to_numpy()
        & (now_cov >= AUTO_MIN_COVERAGE).to_numpy()
    )
    scores = fwd_mean[ok]
    if scores.empty:
        raise SystemExit("No Oct–Dec 2025 issue time has enough data to auto-pick; pass --issue-time.")
    best = scores.idxmax()
    print(f"Auto-picked issue time {best:%Y-%m-%d %H:%M} IST "
          f"(mean core-station AQI over the next 72 h: {scores.max():.0f})")
    return best


def parse_issue_time(text: str, ctx: FeatureContext) -> pd.Timestamp:
    t = pd.Timestamp(text)
    if t.tzinfo is not None:
        t = t.tz_convert(IST).tz_localize(None)
    if t != t.floor("h"):
        t = t.floor("h")
        print(f"Issue time rounded down to {t:%Y-%m-%d %H:%M}")
    earliest = ctx.grid[0] + pd.Timedelta(hours=72)
    if not earliest <= t <= ctx.grid[-1]:
        raise SystemExit(f"--issue-time must be between {earliest} and {ctx.grid[-1]} (IST).")
    if t + pd.Timedelta(hours=HORIZON_HOURS) > ctx.grid[-1]:
        print("Warning: the 72 h window runs past the end of the data; weather and actuals will be partly missing.")
    return t


# --- Prediction ---------------------------------------------------------------

def load_models() -> dict:
    saved = json.loads((ARTIFACTS / "feature_list.json").read_text(encoding="utf-8"))
    if saved["features"] != FEATURES:
        raise SystemExit("Saved models were trained on a different feature list: re-run ml.training.train.")
    return {q: joblib.load(ARTIFACTS / f"lgbm_{q}.joblib") for q in QUANTILES}


def forecast_station(ctx: FeatureContext, st: MlStation, t: pd.Timestamp, models: dict, k: float) -> pd.DataFrame:
    keep = np.asarray(ctx.grid == t)
    rows = finalize(station_rows(ctx, st, keep, range(1, HORIZON_HOURS + 1), require_target=False))
    q = widen(predict_quantiles(models, rows[FEATURES]), k)
    out = pd.DataFrame({
        "target_ts": rows["target_ts"].to_numpy(),
        "horizon": rows["horizon"].to_numpy(),
        "p10": q[:, 0], "p50": q[:, 1], "p90": q[:, 2],
        "actual": rows["target"].to_numpy(dtype=float),  # NaN where not observed
    })
    out["prob_very_poor"] = prob_very_poor(out["p10"], out["p50"], out["p90"])
    out["prob_severe"] = prob_severe(out["p10"], out["p50"], out["p90"])
    return out


# --- Database -----------------------------------------------------------------

def _aware(ts) -> datetime:
    return pd.Timestamp(ts).tz_localize(IST).to_pydatetime()


def _none(v):
    return None if v is None or (isinstance(v, float) and np.isnan(v)) else float(v)


def write_db(t: pd.Timestamp, forecasts: dict[str, pd.DataFrame]) -> None:
    # Imported here so --no-db works without a database or backend/.env.
    from sqlalchemy import delete, insert, select

    from app.core.database import SessionLocal
    from app.models.forecast import Forecast
    from app.models.reading import Reading
    from app.models.station import Station

    aqi = pd.read_parquet(PROCESSED_DIR / "aqi_hourly.parquet", columns=["station_code", "ts_ist", "aqi", "pm25", "pm10"])
    lo, hi = t - pd.Timedelta(days=HISTORY_DAYS), t + pd.Timedelta(hours=HORIZON_HOURS)
    window = aqi[(aqi["ts_ist"] >= lo) & (aqi["ts_ist"] <= hi)]
    issued_at = _aware(t)

    with SessionLocal() as db:
        codes = [s.code for s in STATIONS]
        existing = {s.code: s for s in db.scalars(select(Station).where(Station.code.in_(codes)))}
        stations: dict[str, Station] = {}
        for ms in STATIONS:  # upsert, so this works even if the mock seed was never run
            st = existing.get(ms.code) or Station(code=ms.code)
            st.name, st.lat, st.lon, st.agency = ms.name, ms.lat, ms.lon, ms.agency
            st.data_status = None  # replay: not live data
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
            if r.station_code in forecasts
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
        db.commit()
    print(f"\nDatabase updated: {len(rows):,} forecast points, {len(readings):,} readings "
          f"({lo:%d %b %H:%M} → {hi:%d %b %H:%M} IST). Punjabi Bagh cleared (no recent data).")


# --- Main ---------------------------------------------------------------------

def main() -> None:
    parser = argparse.ArgumentParser(description="Issue a replay forecast and load it into the app DB.")
    parser.add_argument("--issue-time", help='IST, e.g. "2025-11-12 06:00". Default: auto-pick an Oct–Dec 2025 episode.')
    parser.add_argument("--no-db", action="store_true", help="predict and print only; don't touch the database")
    args = parser.parse_args()

    print("Loading data ...")
    ctx = load_context()
    t = parse_issue_time(args.issue_time, ctx) if args.issue_time else pick_issue_time(ctx)
    models = load_models()
    k = load_scale()
    print(f"Issue time {t:%Y-%m-%d %H:%M} IST, band scale k = {k}\n")

    forecasts: dict[str, pd.DataFrame] = {}
    print(f"  {'station':<13}{'AQI now':>8}{'peak P50':>10}  {'at':<11}{'max P(Sev)':>11}{'actual peak':>12}  {'at':<11}{'MAE':>6}{'in P10–P90':>11}")
    errors = []
    for st in RECENT:
        df = forecast_station(ctx, st, t, models, k)
        forecasts[st.code] = df
        now = ctx.wide.at[t, st.code]
        pk = df.loc[df["p50"].idxmax()]
        obs = df.dropna(subset=["actual"])
        if len(obs):
            ak = obs.loc[obs["actual"].idxmax()]
            mae = float(np.mean(np.abs(obs["p50"] - obs["actual"])))
            cov = float(np.mean((obs["p10"] <= obs["actual"]) & (obs["actual"] <= obs["p90"])))
            if not st.low_confidence:
                errors.append(np.abs(obs["p50"] - obs["actual"]).to_numpy())
            actual_txt = f"{ak['actual']:>12.0f}  {pd.Timestamp(ak['target_ts']):%a %H:%M}  {mae:>6.0f}{cov * 100:>10.0f}%"
        else:
            actual_txt = f"{'—':>12}  {'':<11}{'—':>6}{'—':>11}"
        flag = "  [LOW CONFIDENCE]" if st.low_confidence else ""
        now_txt = "—" if np.isnan(now) else f"{now:.0f}"
        print(f"  {st.code:<13}{now_txt:>8}{pk['p50']:>10.0f}  {pd.Timestamp(pk['target_ts']):%a %H:%M}  "
              f"{df['prob_severe'].max() * 100:>10.0f}%{actual_txt}{flag}")
    if errors:
        print(f"\n  Episode MAE, core stations: {np.mean(np.concatenate(errors)):.1f}")

    if args.no_db:
        print("\n--no-db: database not changed.")
    else:
        write_db(t, forecasts)


if __name__ == "__main__":
    main()
