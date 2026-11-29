"""Build ml/data/processed/features.parquet for direct multi-horizon AQI forecasting.

Run from backend/:  python -m ml.features.build_features
                    [--winter-stride 3] [--other-stride 6]

One row = (station, issue time t, horizon h). Features are known at t; weather is taken
at the target time t+h (archive values for training; the Open-Meteo forecast at
prediction time). Target = AQI at t+h, clipped to 0–500.

- Each station is put on a full hourly IST grid 2017-01-01 00:00 → 2025-12-31 23:00.
  Missing AQI stays NaN: no gap filling. LightGBM handles NaN features.
- Issue times need an observed AQI at t (the persistence baseline needs it too).
- To keep the file small, issue times are sampled every `winter_stride` hours in Oct–Feb
  and every `other_stride` hours otherwise. The offset rotates with the day of year, so
  all hours of the day are represented.
- Rows whose target is missing are dropped.
"""
import argparse
from collections.abc import Sequence
from dataclasses import dataclass

import numpy as np
import pandas as pd

from ml.stations import PROCESSED_DIR, STATIONS, MlStation

AQI_PATH = PROCESSED_DIR / "aqi_hourly.parquet"
WEATHER_PATH = PROCESSED_DIR / "weather_hourly.parquet"
OUTPUT = PROCESSED_DIR / "features.parquet"

GRID_START = pd.Timestamp("2017-01-01 00:00")
GRID_END = pd.Timestamp("2025-12-31 23:00")

HORIZONS = (1, 2, 3, 4, 5, 6, 9, 12, 15, 18, 21, 24, 30, 36, 42, 48, 54, 60, 66, 72)
LAGS = (1, 2, 3, 6, 12, 24, 48, 72)
ROLL_WINDOWS = (6, 24, 72)
WINTER_MONTHS = (10, 11, 12, 1, 2)
STUBBLE_MONTHS = (10, 11)  # stubble-burning season for the seasonal wind index

# Diwali (Lakshmi Puja) as observed in Delhi.
DIWALI_DATES = pd.to_datetime([
    "2017-10-19", "2018-11-07", "2019-10-27", "2020-11-14", "2021-11-04",
    "2022-10-24", "2023-11-12", "2024-10-31", "2025-10-20",
])
DIWALI_WINDOW_DAYS = (-1, 2)  # the day before through two days after (firecracker smoke lingers)

STATION_CODES = [s.code for s in STATIONS]  # fixed category order, shared with inference

WEATHER_VARS = (
    "temperature_2m", "relative_humidity_2m", "wind_speed_10m", "wind_direction_10m",
    "precipitation", "surface_pressure", "boundary_layer_height",
)

# --- Feature list (the model's columns, in order) --------------------------------

CATEGORICAL = ["station_code"]
FEATURES = (
    ["horizon", "aqi_now"]
    + [f"aqi_lag_{k}" for k in LAGS]
    + [f"aqi_roll{w}_{stat}" for w in ROLL_WINDOWS for stat in ("mean", "max", "std")]
    + ["aqi_same_hour_prev"]
    + ["city_aqi_now", "city_aqi_lag_1", "city_aqi_lag_24", "city_aqi_roll24_mean"]
    + ["hour", "dow", "doy_sin", "doy_cos", "month", "is_winter", "target_hour", "is_diwali"]
    + ["station_code", "lat", "lon"]
    + ["tgt_temperature_2m", "tgt_relative_humidity_2m", "tgt_wind_speed_10m", "tgt_wind_u",
       "tgt_wind_v", "tgt_precipitation", "tgt_surface_pressure", "tgt_boundary_layer_height",
       "tgt_nw_wind_index"]
)
META = ["issue_ts", "target_ts", "target"]


def _grid() -> pd.DatetimeIndex:
    return pd.date_range(GRID_START, GRID_END, freq="h", name="ts_ist")


def _diwali_flag(ts: pd.DatetimeIndex) -> np.ndarray:
    days = ts.normalize()
    flag = np.zeros(len(ts), dtype=bool)
    lo, hi = DIWALI_WINDOW_DAYS
    for d in DIWALI_DATES:
        flag |= (days >= d + pd.Timedelta(days=lo)) & (days <= d + pd.Timedelta(days=hi))
    return flag


def _weather_frame(weather: pd.DataFrame, code: str, grid: pd.DatetimeIndex) -> pd.DataFrame:
    """Per-station weather on the grid, plus derived wind components."""
    w = weather[weather["station_code"] == code].set_index("ts_ist")[list(WEATHER_VARS)]
    w = w[~w.index.duplicated()].reindex(grid).astype("float32")
    rad = np.deg2rad(w["wind_direction_10m"])
    speed = w["wind_speed_10m"]
    # Meteorological convention: direction is where the wind comes FROM.
    w["wind_u"] = -speed * np.sin(rad)
    w["wind_v"] = -speed * np.cos(rad)
    # Component of the wind blowing FROM the north-west (315°): positive for NW winds,
    # which carry Punjab/Haryana stubble smoke into Delhi.
    nw = speed * np.cos(rad - np.deg2rad(315))
    w["nw_wind_index"] = (nw * grid.month.isin(STUBBLE_MONTHS)).astype("float32")
    return w.drop(columns=["wind_direction_10m"])


def _issue_mask(grid: pd.DatetimeIndex, winter_stride: int, other_stride: int) -> np.ndarray:
    doy = grid.dayofyear.to_numpy()
    hour = grid.hour.to_numpy()
    winter = grid.month.isin(WINTER_MONTHS)
    stride = np.where(winter, winter_stride, other_stride)
    return (hour % stride) == (doy % stride)


@dataclass
class FeatureContext:
    """Everything needed to build feature rows for any station and issue time."""
    grid: pd.DatetimeIndex
    wide: pd.DataFrame  # hour x station AQI (NaN where missing)
    city_feats: pd.DataFrame
    calendar: pd.DataFrame
    weather: pd.DataFrame


def load_context() -> FeatureContext:
    """Training/replay context: the processed 2017–2025 AQI and archive weather."""
    aqi = pd.read_parquet(AQI_PATH, columns=["station_code", "ts_ist", "aqi"])
    weather = pd.read_parquet(WEATHER_PATH)
    return make_context(aqi, weather, _grid())


def make_context(aqi: pd.DataFrame, weather: pd.DataFrame, grid: pd.DatetimeIndex) -> FeatureContext:
    """Build a FeatureContext from any AQI + weather frames on any hourly IST grid.

    aqi:     station_code, ts_ist (naive IST, hour-ending), aqi
    weather: station_code, ts_ist and the WEATHER_VARS columns
    Used by training (2017–2025 grid) and live inference (last days + 72 h ahead), so
    both build features with exactly the same code.
    """
    grid = pd.DatetimeIndex(grid, name="ts_ist")
    wide = (
        aqi.pivot_table(index="ts_ist", columns="station_code", values="aqi", aggfunc="first")
        .reindex(index=grid, columns=STATION_CODES)
        .astype("float32")
    )
    city = wide.mean(axis=1, skipna=True)
    city_feats = pd.DataFrame({
        "city_aqi_now": city,
        "city_aqi_lag_1": city.shift(1),
        "city_aqi_lag_24": city.shift(24),
        "city_aqi_roll24_mean": city.rolling(24, min_periods=12).mean(),
    }).astype("float32")

    # Issue-time calendar features (shared by all stations).
    doy = grid.dayofyear.to_numpy()
    calendar = pd.DataFrame({
        "hour": grid.hour.astype("int8"),
        "dow": grid.dayofweek.astype("int8"),
        "doy_sin": np.sin(2 * np.pi * doy / 365.25).astype("float32"),
        "doy_cos": np.cos(2 * np.pi * doy / 365.25).astype("float32"),
        "month": grid.month.astype("int8"),
        "is_winter": grid.month.isin(WINTER_MONTHS).astype("int8"),
    }, index=grid)
    return FeatureContext(grid, wide, city_feats, calendar, weather)


def station_rows(
    ctx: FeatureContext,
    station: MlStation,
    keep: np.ndarray,
    horizons: Sequence[int],
    require_target: bool = True,
) -> pd.DataFrame:
    """Feature rows for one station at the issue times where `keep` is True.

    Training uses require_target=True (rows without an observed target are dropped).
    Prediction passes require_target=False; `target` is then NaN where unknown.
    """
    grid = ctx.grid
    s = ctx.wide[station.code]
    base = pd.DataFrame(index=grid)
    base["aqi_now"] = s
    for k in LAGS:
        base[f"aqi_lag_{k}"] = s.shift(k)
    for w in ROLL_WINDOWS:
        r = s.rolling(w, min_periods=max(2, w // 2))
        base[f"aqi_roll{w}_mean"] = r.mean()
        base[f"aqi_roll{w}_max"] = r.max()
        base[f"aqi_roll{w}_std"] = r.std()
    base = base.astype("float32").join(ctx.city_feats).join(ctx.calendar)
    base["lat"] = np.float32(station.lat)
    base["lon"] = np.float32(station.lon)

    weather_st = _weather_frame(ctx.weather, station.code, grid)
    issue = base[keep]
    issue_ts = grid[keep]

    frames: list[pd.DataFrame] = []
    for h in horizons:
        target = s.shift(-h)[keep].to_numpy()
        ok = ~np.isnan(target) if require_target else np.ones(len(target), dtype=bool)
        if not ok.any():
            continue
        f = issue[ok].copy()
        f["horizon"] = np.int16(h)
        f["issue_ts"] = issue_ts[ok]
        target_ts = issue_ts[ok] + pd.Timedelta(hours=h)
        f["target_ts"] = target_ts
        f["target"] = np.clip(target[ok], 0, 500).astype("float32")
        # Most recent observation at the target's hour of day (known at t).
        back = 24 * int(np.ceil(h / 24))
        f["aqi_same_hour_prev"] = s.shift(back - h)[keep][ok].to_numpy()
        f["target_hour"] = target_ts.hour.astype("int8")
        f["is_diwali"] = _diwali_flag(target_ts).astype("int8")
        wt = weather_st.shift(-h)[keep][ok]
        for col in wt.columns:
            f[f"tgt_{col}"] = wt[col].to_numpy()
        f["station_code"] = station.code
        frames.append(f)
    if not frames:
        return pd.DataFrame()
    return pd.concat(frames, ignore_index=True)


def finalize(df: pd.DataFrame) -> pd.DataFrame:
    """Fixed categories and column order (same for training and prediction)."""
    df = df.copy()
    df["station_code"] = pd.Categorical(df["station_code"].astype(str), categories=STATION_CODES)
    return df[["station_code", *META, *[c for c in FEATURES if c != "station_code"]]]


def build(winter_stride: int, other_stride: int) -> pd.DataFrame:
    ctx = load_context()
    issue_mask = _issue_mask(ctx.grid, winter_stride, other_stride)
    frames: list[pd.DataFrame] = []
    for st in STATIONS:
        keep = issue_mask & ctx.wide[st.code].notna().to_numpy()
        rows = station_rows(ctx, st, keep, HORIZONS)
        print(f"  {st.code:<13} {len(rows):>9,} rows")
        if len(rows):
            frames.append(rows)
    df = finalize(pd.concat(frames, ignore_index=True))
    return df.sort_values(["station_code", "issue_ts", "horizon"]).reset_index(drop=True)


def main() -> None:
    parser = argparse.ArgumentParser(description="Build the multi-horizon feature table.")
    parser.add_argument("--winter-stride", type=int, default=3, help="issue every N hours in Oct–Feb (default 3)")
    parser.add_argument("--other-stride", type=int, default=6, help="issue every N hours otherwise (default 6)")
    args = parser.parse_args()

    print(f"Building features (issue stride: {args.winter_stride} h winter, {args.other_stride} h otherwise)")
    df = build(args.winter_stride, args.other_stride)
    df.to_parquet(OUTPUT, index=False)
    mb = df.memory_usage(deep=True).sum() / 1e6
    print(f"\nWrote {OUTPUT}")
    print(f"  {len(df):,} rows x {len(FEATURES)} features  (~{mb:,.0f} MB in memory)")
    print(f"  issue times {df['issue_ts'].min()} -> {df['issue_ts'].max()}")
    print(f"  horizons: {', '.join(map(str, HORIZONS))}")


if __name__ == "__main__":
    main()
