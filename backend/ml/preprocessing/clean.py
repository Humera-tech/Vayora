"""Build ml/data/processed/aqi_hourly.parquet: one hourly AQI series per station.

Run from backend/:  python -m ml.preprocessing.clean

Sources
- "hist"   ml/data/raw/aqi/*.csv (2017–2023): hourly AQI in a wide layout. Two variants:
           (a) "Year,YYYY" rows, then "Month-YYYY,00:00:00,...,23:00:00" header rows,
               then "day,v0,...,v23" rows (empty months show up as a quoted blank line);
           (b) ito..csv: an "_id" column first, then the same month/day + 24 hours
               (days sometimes written as "1.0").
           Values are used as-is. Their hour labels are treated as hour-ending IST.
- "recent" ml/data/raw/aqi_2024_25/*.csv (2024–2025): 15-min PM2.5/PM10 concentrations.
           Timestamps say +0000 but are really IST local time (solar radiation peaks at
           12–13 h on the raw labels), so the offset is ignored. The trailing footer row
           (no timestamp) is dropped. 15-min values are averaged into hour-ending bins:
           [00:00, 01:00) is labelled 01:00, matching the historical labels.
           AQI = max(1-hour CPCB sub-index of PM2.5, of PM10), using whichever is present.

AQI is capped at 500 (CPCB ceiling); is_capped marks hours at the ceiling.

Output columns: station_code, ts_ist (naive datetime, IST), aqi, pm25, pm10,
source ("hist" | "recent"), is_capped. Only hours with an AQI are written; one row per
(station_code, ts_ist), sorted by both.
"""
import calendar
import csv
import re
from pathlib import Path

import numpy as np
import pandas as pd

from ml.stations import HIST_DIR, PROCESSED_DIR, RECENT_DIR, STATIONS, MlStation

OUTPUT = PROCESSED_DIR / "aqi_hourly.parquet"
AQI_CAP = 500.0

_MONTHS = {name: i for i, name in enumerate(calendar.month_name) if name}
_MONTH_HEADER = re.compile(r"^([A-Za-z]+)-(\d{4})$")

# CPCB National AQI breakpoints: (conc_lo, conc_hi, index_lo, index_hi), µg/m³.
# Bands are treated as continuous, e.g. PM2.5 30 < c <= 60 -> 50..100.
PM25_BREAKPOINTS = [(0, 30, 0, 50), (30, 60, 50, 100), (60, 90, 100, 200),
                    (90, 120, 200, 300), (120, 250, 300, 400), (250, 380, 400, 500)]
PM10_BREAKPOINTS = [(0, 50, 0, 50), (50, 100, 50, 100), (100, 250, 100, 200),
                    (250, 350, 200, 300), (350, 430, 300, 400), (430, 510, 400, 500)]


# --- CPCB sub-index ------------------------------------------------------------

def sub_index(conc: pd.Series, breakpoints: list[tuple[float, float, float, float]]) -> pd.Series:
    """Piecewise-linear CPCB sub-index; NaN stays NaN; anything above the top band is 500."""
    c = conc.to_numpy(dtype=float)
    out = np.full(c.shape, np.nan)
    for c_lo, c_hi, i_lo, i_hi in breakpoints:
        m = (c >= c_lo) & (c <= c_hi) if c_lo == 0 else (c > c_lo) & (c <= c_hi)
        out[m] = i_lo + (c[m] - c_lo) * (i_hi - i_lo) / (c_hi - c_lo)
    out[c > breakpoints[-1][1]] = AQI_CAP
    return pd.Series(out, index=conc.index)


def aqi_from_pm(pm25: pd.Series, pm10: pd.Series) -> pd.Series:
    """Hourly CPCB AQI = max(PM2.5 sub-index, PM10 sub-index), using whichever is present.

    Shared by the 2024–25 files (load_recent) and the live OpenAQ ingest.
    """
    return pd.Series(np.fmax(sub_index(pm25, PM25_BREAKPOINTS), sub_index(pm10, PM10_BREAKPOINTS)), index=pm25.index)


# --- Historical (2017–2023) ---------------------------------------------------

def parse_hist(path: Path) -> pd.Series:
    """Hourly AQI series (index = naive IST timestamps) from either wide layout."""
    stamps: list[pd.Timestamp] = []
    values: list[float] = []
    offset = 0  # 1 when the file has a leading "_id" column
    month: tuple[int, int] | None = None
    with path.open(newline="", encoding="utf-8-sig") as f:
        for row in csv.reader(f):
            if not row:
                continue
            if row[0].strip() == "_id":
                offset = 1
            if len(row) <= offset:
                continue
            key = row[offset].strip()
            header = _MONTH_HEADER.match(key)
            if header:
                month = (int(header.group(2)), _MONTHS[header.group(1)])
                continue
            try:
                day = int(float(key))
            except ValueError:
                continue  # "Year,2017", blank and quoted-blank lines
            if month is None:
                continue
            year, mon = month
            if not 1 <= day <= calendar.monthrange(year, mon)[1]:
                continue
            base = pd.Timestamp(year, mon, day)
            for hour, cell in enumerate(row[offset + 1: offset + 25]):
                cell = cell.strip()
                if not cell:
                    continue
                try:
                    v = float(cell)
                except ValueError:
                    continue
                stamps.append(base + pd.Timedelta(hours=hour))
                values.append(v)
    s = pd.Series(values, index=pd.DatetimeIndex(stamps), dtype=float).sort_index()
    return s[~s.index.duplicated(keep="first")]


def load_hist(station: MlStation) -> pd.DataFrame:
    aqi = parse_hist(HIST_DIR / station.hist_file)
    aqi = aqi[(aqi >= 0)].clip(upper=AQI_CAP)
    return pd.DataFrame({
        "station_code": station.code,
        "ts_ist": aqi.index,
        "aqi": aqi.round().to_numpy(),
        "pm25": np.nan,
        "pm10": np.nan,
        "source": "hist",
    })


# --- Recent (2024–2025) -------------------------------------------------------

def _find_column(columns: pd.Index, prefix: str) -> str:
    for c in columns:
        if c.startswith(prefix):
            return c
    raise KeyError(f"No column starting with {prefix!r}")


def load_recent(station: MlStation) -> pd.DataFrame:
    path = RECENT_DIR / station.recent_file  # type: ignore[operator]
    header = pd.read_csv(path, nrows=0).columns
    c25, c10 = _find_column(header, "PM2.5"), _find_column(header, "PM10")
    df = pd.read_csv(path, usecols=["Timestamp", c25, c10], low_memory=False)
    df = df.dropna(subset=["Timestamp"])  # footer row
    # "2024-01-01T00:00:00.000000+0000" -> keep the wall-clock part, which is IST.
    ts = pd.to_datetime(df["Timestamp"].str[:19], format="%Y-%m-%dT%H:%M:%S")
    conc = df[[c25, c10]].set_axis(["pm25", "pm10"], axis=1).set_index(ts)
    conc = conc.apply(pd.to_numeric, errors="coerce").where(lambda x: x >= 0)
    conc = conc[~conc.index.duplicated(keep="first")]

    hourly = conc.resample("h", closed="left", label="right").mean()
    aqi = aqi_from_pm(hourly["pm25"], hourly["pm10"])
    out = pd.DataFrame({
        "station_code": station.code,
        "ts_ist": hourly.index,
        "aqi": aqi.round().to_numpy(),
        "pm25": hourly["pm25"].round(1).to_numpy(),
        "pm10": hourly["pm10"].round(1).to_numpy(),
        "source": "recent",
    })
    return out.dropna(subset=["aqi"])


# --- Build ----------------------------------------------------------------------

def build() -> pd.DataFrame:
    frames = []
    for st in STATIONS:
        frames.append(load_hist(st))
        if st.recent_file:
            frames.append(load_recent(st))
    df = pd.concat(frames, ignore_index=True)
    df = df.sort_values(["station_code", "ts_ist", "source"])
    # The two sources don't overlap; if they ever do, keep the PM-backed "recent" row.
    df = df.drop_duplicates(["station_code", "ts_ist"], keep="last").reset_index(drop=True)
    df["is_capped"] = df["aqi"] >= AQI_CAP
    df["station_code"] = df["station_code"].astype("string")
    df["source"] = df["source"].astype("string")
    return df[["station_code", "ts_ist", "aqi", "pm25", "pm10", "source", "is_capped"]]


def _missing_pct(ts: pd.Series) -> float:
    span = (ts.max() - ts.min()) / pd.Timedelta(hours=1) + 1
    return 100 * (1 - len(ts) / span)


def print_summary(df: pd.DataFrame) -> None:
    print(f"Wrote {OUTPUT}  ({len(df):,} rows)")
    print(f"{'station':<13} {'source':<7} {'rows':>7}  {'first':<16} {'last':<16} {'missing%':>8} {'capped%':>8}  note")
    for st in STATIONS:
        for source in ("hist", "recent"):
            part = df[(df["station_code"] == st.code) & (df["source"] == source)]
            if part.empty:
                print(f"{st.code:<13} {source:<7} {'—':>7}  no data")
                continue
            note = []
            if st.low_confidence:
                note.append("LOW CONFIDENCE")
            if st.train_only:
                note.append("TRAIN ONLY")
            print(
                f"{st.code:<13} {source:<7} {len(part):>7,}  "
                f"{part['ts_ist'].min():%Y-%m-%d %H:%M} {part['ts_ist'].max():%Y-%m-%d %H:%M} "
                f"{_missing_pct(part['ts_ist']):>8.1f} {100 * part['is_capped'].mean():>8.1f}  {', '.join(note)}"
            )
    print("missing% = hours without an AQI between that source's first and last hour.")


def main() -> None:
    PROCESSED_DIR.mkdir(parents=True, exist_ok=True)
    df = build()
    assert not df.duplicated(["station_code", "ts_ist"]).any()
    df.to_parquet(OUTPUT, index=False)
    print_summary(df)


if __name__ == "__main__":
    main()
