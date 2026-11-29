"""Download hourly historical weather from the Open-Meteo Archive API for every station.

Run from backend/:  python -m ml.ingest.open_meteo            (use cached years)
                    python -m ml.ingest.open_meteo --refresh  (download everything again)

- One request per station per calendar year, 2017–2025, timezone Asia/Kolkata.
- Raw JSON responses are cached in ml/data/raw/weather/<station>_<year>.json, so a
  re-run (e.g. after a network failure) only downloads the missing years.
- Retries with exponential backoff on network errors, 429 and 5xx responses.
- If the API rejects boundary_layer_height it is dropped and reported; the other
  variables are still downloaded.
- Output: ml/data/processed/weather_hourly.parquet with
  station_code, ts_ist (naive datetime, IST) and one column per variable.

Units: temperature °C, humidity %, wind speed m/s, wind direction °, precipitation mm
(sum over the preceding hour), surface pressure hPa, boundary layer height m.
Open-Meteo's default model grid is ~0.1° (~10 km), so nearby stations can share values.
No API key is needed.

Live: fetch_forecast() calls the Open-Meteo FORECAST API instead (past 3 days + next
72 h, same variables/units), for ml.inference.predict_live.
"""
import argparse
import json
import time
from datetime import date

import httpx
import numpy as np
import pandas as pd

from ml.stations import PROCESSED_DIR, STATIONS, WEATHER_RAW_DIR, MlStation

ARCHIVE_URL = "https://archive-api.open-meteo.com/v1/archive"
OUTPUT = PROCESSED_DIR / "weather_hourly.parquet"
START_YEAR, END_YEAR = 2017, 2025
TIMEZONE = "Asia/Kolkata"

VARIABLES = [
    "temperature_2m",
    "relative_humidity_2m",
    "wind_speed_10m",
    "wind_direction_10m",
    "precipitation",
    "surface_pressure",
    "boundary_layer_height",
]
OPTIONAL = {"boundary_layer_height"}

MAX_ATTEMPTS = 6
BACKOFF_SECONDS = 5  # 5, 10, 20, 40, 80 s
DELAY_BETWEEN_REQUESTS = 1.5
TIMEOUT = httpx.Timeout(90.0, connect=20.0)


class VariableRejected(Exception):
    """The API answered 400 because it doesn't know a requested variable."""


def _cache_path(station: MlStation, year: int):
    return WEATHER_RAW_DIR / f"{station.code}_{year}.json"


def _valid_payload(payload: dict, variables: list[str]) -> bool:
    hourly = payload.get("hourly")
    return isinstance(hourly, dict) and "time" in hourly and all(v in hourly for v in variables)


def _request(client: httpx.Client, station: MlStation, year: int, variables: list[str]) -> dict:
    last_day = min(date(year, 12, 31), date.today())
    params = {
        "latitude": station.lat,
        "longitude": station.lon,
        "start_date": f"{year}-01-01",
        "end_date": last_day.isoformat(),
        "hourly": ",".join(variables),
        "timezone": TIMEZONE,
        "wind_speed_unit": "ms",
    }
    for attempt in range(1, MAX_ATTEMPTS + 1):
        wait = BACKOFF_SECONDS * 2 ** (attempt - 1)
        try:
            resp = client.get(ARCHIVE_URL, params=params)
        except httpx.HTTPError as exc:
            reason = f"{type(exc).__name__}: {exc}"
        else:
            if resp.status_code == 200:
                payload = resp.json()
                if _valid_payload(payload, variables):
                    return payload
                reason = "incomplete response"
            elif resp.status_code == 400:
                text = resp.text
                bad = [v for v in OPTIONAL if v in variables and v in text]
                if bad:
                    raise VariableRejected(bad[0])
                raise RuntimeError(f"{station.code} {year}: HTTP 400 {text[:300]}")
            elif resp.status_code == 429:
                reason = "rate limited (429)"
                wait = max(wait, 60)
            else:
                reason = f"HTTP {resp.status_code}"
        if attempt == MAX_ATTEMPTS:
            raise RuntimeError(f"{station.code} {year}: giving up after {MAX_ATTEMPTS} attempts ({reason})")
        print(f"    {station.code} {year}: {reason}; retrying in {wait}s ({attempt}/{MAX_ATTEMPTS - 1})")
        time.sleep(wait)
    raise AssertionError("unreachable")


def download(refresh: bool) -> tuple[list[str], set[str]]:
    """Fill the cache. Returns (variables actually used, variables skipped)."""
    WEATHER_RAW_DIR.mkdir(parents=True, exist_ok=True)
    variables = list(VARIABLES)
    skipped: set[str] = set()
    with httpx.Client(timeout=TIMEOUT, headers={"User-Agent": "vayora-ml/0.1"}) as client:
        for station in STATIONS:
            for year in range(START_YEAR, END_YEAR + 1):
                path = _cache_path(station, year)
                if not refresh and path.exists():
                    try:
                        if _valid_payload(json.loads(path.read_text(encoding="utf-8")), variables):
                            continue
                    except (OSError, json.JSONDecodeError):
                        pass  # corrupt cache file: download again
                while True:
                    try:
                        payload = _request(client, station, year, variables)
                        break
                    except VariableRejected as exc:
                        name = str(exc)
                        print(f"  ! The API does not offer {name}; continuing without it.")
                        variables.remove(name)
                        skipped.add(name)
                tmp = path.with_suffix(".json.tmp")
                tmp.write_text(json.dumps(payload), encoding="utf-8")
                tmp.replace(path)  # atomic: a crash never leaves a half-written cache file
                print(f"  downloaded {station.code} {year}")
                time.sleep(DELAY_BETWEEN_REQUESTS)
    return variables, skipped


def build(variables: list[str]) -> pd.DataFrame:
    frames = []
    for station in STATIONS:
        for year in range(START_YEAR, END_YEAR + 1):
            payload = json.loads(_cache_path(station, year).read_text(encoding="utf-8"))
            hourly = payload["hourly"]
            frame = pd.DataFrame({v: hourly[v] for v in variables if v in hourly})
            frame.insert(0, "ts_ist", pd.to_datetime(hourly["time"], format="%Y-%m-%dT%H:%M"))
            frame.insert(0, "station_code", station.code)
            frames.append(frame)
    df = pd.concat(frames, ignore_index=True)
    df["station_code"] = df["station_code"].astype("string")
    for v in variables:
        if v in df:
            df[v] = pd.to_numeric(df[v], errors="coerce").astype("float32")
    df = df.drop_duplicates(["station_code", "ts_ist"]).sort_values(["station_code", "ts_ist"])
    return df.reset_index(drop=True)


def print_summary(df: pd.DataFrame, skipped: set[str]) -> None:
    print(f"\nWrote {OUTPUT}  ({len(df):,} rows)")
    value_cols = [c for c in df.columns if c not in ("station_code", "ts_ist")]
    for code, part in df.groupby("station_code", sort=False):
        missing = part[value_cols].isna().mean().mean() * 100
        print(f"  {code:<13} {len(part):>7,} rows  {part['ts_ist'].min():%Y-%m-%d %H:%M} -> "
              f"{part['ts_ist'].max():%Y-%m-%d %H:%M}  missing {missing:.2f}%")
    print(f"Variables: {', '.join(value_cols)}")
    if skipped:
        print(f"NOT AVAILABLE (skipped): {', '.join(sorted(skipped))}")


# --- Live: Open-Meteo FORECAST API (used by ml.inference.predict_live) ------------------

FORECAST_URL = "https://api.open-meteo.com/v1/forecast"
LIVE_WEATHER_OUTPUT = PROCESSED_DIR / "live_weather_hourly.parquet"


def _get_forecast(client: httpx.Client, station: MlStation, variables: list[str], past_days: int, forecast_days: int) -> dict:
    """One station's forecast payload, with the same retry/backoff policy as the archive."""
    params = {
        "latitude": station.lat,
        "longitude": station.lon,
        "hourly": ",".join(variables),
        "timezone": TIMEZONE,
        "wind_speed_unit": "ms",
        "past_days": past_days,
        "forecast_days": forecast_days,
    }
    for attempt in range(1, MAX_ATTEMPTS + 1):
        wait = BACKOFF_SECONDS * 2 ** (attempt - 1)
        try:
            resp = client.get(FORECAST_URL, params=params)
        except httpx.HTTPError as exc:
            reason = f"{type(exc).__name__}: {exc}"
        else:
            if resp.status_code == 200:
                payload = resp.json()
                if _valid_payload(payload, variables):
                    return payload
                reason = "incomplete response"
            elif resp.status_code == 400:
                bad = [v for v in OPTIONAL if v in variables and v in resp.text]
                if bad:
                    raise VariableRejected(bad[0])
                raise RuntimeError(f"{station.code} forecast: HTTP 400 {resp.text[:300]}")
            elif resp.status_code == 429:
                reason = "rate limited (429)"
                wait = max(wait, 60)
            else:
                reason = f"HTTP {resp.status_code}"
        if attempt == MAX_ATTEMPTS:
            raise RuntimeError(f"{station.code} forecast: giving up after {MAX_ATTEMPTS} attempts ({reason})")
        print(f"    {station.code} forecast: {reason}; retrying in {wait}s ({attempt}/{MAX_ATTEMPTS - 1})")
        time.sleep(wait)
    raise AssertionError("unreachable")


def fetch_forecast(stations=STATIONS, past_days: int = 3, forecast_days: int = 5, save: bool = True) -> pd.DataFrame:
    """Hourly weather for the past `past_days` days and the next ~72 h+ per station.

    Same variables, units (wind m/s) and timezone (Asia/Kolkata) as the training archive,
    and the same output shape as weather_hourly.parquet: station_code, ts_ist (naive
    IST), one float32 column per variable. forecast_days counts today, so 5 always
    covers 72 h ahead. If the API rejects boundary_layer_height, the column is kept as
    NaN (LightGBM treats it as missing) and a warning is printed.
    """
    variables = list(VARIABLES)
    frames = []
    with httpx.Client(timeout=TIMEOUT, headers={"User-Agent": "vayora-ml/0.1"}) as client:
        for station in stations:
            while True:
                try:
                    payload = _get_forecast(client, station, variables, past_days, forecast_days)
                    break
                except VariableRejected as exc:
                    print(f"  ! Open-Meteo forecast does not offer {exc}; it will be missing (NaN).")
                    variables.remove(str(exc))
            hourly = payload["hourly"]
            frame = pd.DataFrame({v: hourly.get(v) for v in VARIABLES if v in hourly})
            frame.insert(0, "ts_ist", pd.to_datetime(hourly["time"], format="%Y-%m-%dT%H:%M"))
            frame.insert(0, "station_code", station.code)
            frames.append(frame)
            time.sleep(0.3)
    df = pd.concat(frames, ignore_index=True)
    df["station_code"] = df["station_code"].astype("string")
    for v in VARIABLES:
        df[v] = pd.to_numeric(df[v], errors="coerce").astype("float32") if v in df else np.float32("nan")
    df = df.drop_duplicates(["station_code", "ts_ist"]).sort_values(["station_code", "ts_ist"]).reset_index(drop=True)
    if save:
        PROCESSED_DIR.mkdir(parents=True, exist_ok=True)
        df.to_parquet(LIVE_WEATHER_OUTPUT, index=False)
    return df


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--refresh", action="store_true", help="ignore the cache and download everything again")
    args = parser.parse_args()

    variables, skipped = download(args.refresh)
    PROCESSED_DIR.mkdir(parents=True, exist_ok=True)
    df = build(variables)
    df.to_parquet(OUTPUT, index=False)
    print_summary(df, skipped)


if __name__ == "__main__":
    main()
