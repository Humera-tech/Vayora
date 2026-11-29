"""Live AQI from OpenAQ v3: last 7 days of hourly PM2.5/PM10 for our 10 stations.

Run from backend/:  python -m ml.ingest.openaq_live
                    python -m ml.ingest.openaq_live --refresh-locations   (re-match stations + sensors)
                    python -m ml.ingest.openaq_live --debug [STATION_CODE] (raw first responses)

1. Location matching (cached in ml/data/raw/openaq_locations.json):
   GET /v3/locations?coordinates=<lat>,<lon>&radius=3000 per station. Candidates are
   scored: station name match first, then a reference monitor from CPCB/DPCC/IITM, then
   having PM2.5/PM10 sensors, recency and distance. A mapping table is printed so the
   matches can be checked by eye.
   Each matched location's sensors are listed (GET /v3/locations/{id}/sensors); per
   pm25/pm10 the sensor with the most recent datetimeLast is used (old and new sensors
   can coexist at one location).
2. Hourly data: GET /v3/sensors/{id}/hours for the last 7 days, per PM sensor (UTC ISO
   8601 with Z, limit=1000, paged). If it returns 0 rows, GET /v3/sensors/{id}/measurements
   for the same window is averaged into hour-ending IST bins like clean.py.
   OpenAQ's hourly period ends at datetimeTo, so that instant (converted to IST) is the
   hour-ending label, the same convention as the 2024–25 training data. OpenAQ hours are
   UTC-aligned, i.e. they end at :30 IST; they are floored to the IST hour (a 30-min shift,
   never into the future).
3. AQI = max(PM2.5 sub-index, PM10 sub-index) via ml.preprocessing.clean.aqi_from_pm
   (the exact function used for the 2024–25 data).
4. Status per station: "live" (data in the last 6 h), "stale" (older data only) or
   "no_data" (no location/sensors/rows).

Output: ml/data/processed/live_aqi_hourly.parquet
        (station_code, ts_ist, aqi, pm25, pm10, source="openaq", is_capped)
        ml/data/processed/live_status.json  (per-station status + matched location)

Needs OPENAQ_API_KEY in backend/.env (sent as X-API-Key). Free tier: 60 requests/min,
so requests are spaced out and retried with backoff on 429/5xx.
"""
import argparse
import json
import math
import os
import re
import time
from datetime import datetime, timedelta, timezone

import httpx
import pandas as pd
from dotenv import dotenv_values

from ml.preprocessing.clean import AQI_CAP, aqi_from_pm
from ml.stations import ML_DIR, PROCESSED_DIR, RAW_DIR, STATIONS, MlStation

BASE_URL = "https://api.openaq.org/v3"
LOCATIONS_CACHE = RAW_DIR / "openaq_locations.json"
OUTPUT = PROCESSED_DIR / "live_aqi_hourly.parquet"
STATUS_OUTPUT = PROCESSED_DIR / "live_status.json"

SEARCH_RADIUS_M = 3000
HISTORY_DAYS = 7
STALE_AFTER_HOURS = 6
IST = timezone(timedelta(hours=5, minutes=30))

REQUEST_GAP_S = 1.1  # ~55 requests/min, under the free tier's 60/min
MAX_ATTEMPTS = 6
BACKOFF_S = 4  # 4, 8, 16, 32, 64 s
TIMEOUT = httpx.Timeout(45.0, connect=15.0)

REFERENCE_AGENCIES = ("cpcb", "dpcc", "iitm", "central pollution control board", "delhi pollution control committee")
# Normalised name fragments that identify each station in OpenAQ location names.
ALIASES: dict[str, tuple[str, ...]] = {
    "anand_vihar": ("anandvihar",),
    "ito": ("ito",),
    "punjabi_bagh": ("punjabibagh",),
    "rk_puram": ("rkpuram",),
    "dwarka_sec8": ("dwarkasector8", "dwarkasec8", "dwarka"),
    "rohini": ("rohini",),
    "lodhi_road": ("lodhiroad", "lodhi"),
    "mandir_marg": ("mandirmarg",),
    "jahangirpuri": ("jahangirpuri",),
    "okhla_phase2": ("okhlaphase2", "okhla"),
}
PARAMS = ("pm25", "pm10")


# --- HTTP ------------------------------------------------------------------------------

def _api_key() -> str:
    key = os.environ.get("OPENAQ_API_KEY") or dotenv_values(ML_DIR.parent / ".env").get("OPENAQ_API_KEY") or ""
    key = key.strip()
    if not key:
        raise SystemExit("OPENAQ_API_KEY is not set (backend/.env).")
    return key


class Api:
    """Tiny OpenAQ client: spaced requests, retries with exponential backoff."""

    def __init__(self, key: str) -> None:
        self.client = httpx.Client(base_url=BASE_URL, timeout=TIMEOUT, headers={"X-API-Key": key, "User-Agent": "vayora-ml/0.1"})
        self._last = 0.0
        self.calls = 0

    def close(self) -> None:
        self.client.close()

    def get(self, path: str, params: dict | None = None) -> dict:
        for attempt in range(1, MAX_ATTEMPTS + 1):
            gap = REQUEST_GAP_S - (time.monotonic() - self._last)
            if gap > 0:
                time.sleep(gap)
            self._last = time.monotonic()
            self.calls += 1
            wait = BACKOFF_S * 2 ** (attempt - 1)
            try:
                resp = self.client.get(path, params=params)
            except httpx.HTTPError as exc:
                reason = f"{type(exc).__name__}: {exc}"
            else:
                if resp.status_code == 200:
                    return resp.json()
                if resp.status_code in (401, 403):
                    raise SystemExit(f"OpenAQ rejected the API key (HTTP {resp.status_code}). Check OPENAQ_API_KEY.")
                if resp.status_code == 404:
                    return {"results": []}
                if resp.status_code == 429:
                    reset = resp.headers.get("x-ratelimit-reset")
                    wait = max(wait, int(reset) + 1 if reset and reset.isdigit() else 60)
                    reason = "rate limited (429)"
                elif resp.status_code >= 500:
                    reason = f"HTTP {resp.status_code}"
                else:
                    raise RuntimeError(f"OpenAQ {path}: HTTP {resp.status_code} {resp.text[:300]}")
            if attempt == MAX_ATTEMPTS:
                raise RuntimeError(f"OpenAQ {path}: giving up after {MAX_ATTEMPTS} attempts ({reason})")
            print(f"    {path}: {reason}; retrying in {wait}s ({attempt}/{MAX_ATTEMPTS - 1})")
            time.sleep(wait)
        raise AssertionError("unreachable")


# --- Location matching -------------------------------------------------------------

def _norm(text: str | None) -> str:
    return re.sub(r"[^a-z0-9]", "", (text or "").lower())


def _haversine_m(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6_371_000.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = p2 - p1, math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def _sensors(loc: dict) -> dict[str, int]:
    out: dict[str, int] = {}
    for s in loc.get("sensors") or []:
        name = ((s.get("parameter") or {}).get("name") or "").lower()
        if name in PARAMS and name not in out:
            out[name] = s["id"]
    return out


def _last_utc(loc: dict) -> str | None:
    return ((loc.get("datetimeLast") or {}).get("utc")) or None


def _name_matches(st: MlStation, loc: dict) -> bool:
    name = _norm(loc.get("name"))
    return any(a in name for a in ALIASES.get(st.code, (_norm(st.name),)))


def _score(st: MlStation, loc: dict) -> tuple[float, float]:
    owner = " ".join(filter(None, [(loc.get("owner") or {}).get("name"), (loc.get("provider") or {}).get("name"), loc.get("name")])).lower()
    coords = loc.get("coordinates") or {}
    dist = _haversine_m(st.lat, st.lon, coords.get("latitude", st.lat), coords.get("longitude", st.lon))
    sensors = _sensors(loc)
    score = 0.0
    if _name_matches(st, loc):
        score += 100
    if st.agency.lower() in owner:
        score += 40
    elif any(a in owner for a in REFERENCE_AGENCIES):
        score += 25
    if loc.get("isMonitor"):
        score += 20
    if loc.get("isMobile"):
        score -= 50
    score += 10 * len(sensors)
    last = _last_utc(loc)
    if last:
        age_h = (datetime.now(timezone.utc) - datetime.fromisoformat(last.replace("Z", "+00:00"))).total_seconds() / 3600
        score += 15 if age_h <= 24 else (5 if age_h <= 24 * 7 else -20)
    score -= dist / 300  # -10 per 3 km
    return score, dist


def _ts_utc(obj: dict | None) -> str | None:
    return ((obj or {}).get("utc")) or None


def _parse_utc(iso: str | None) -> datetime | None:
    if not iso:
        return None
    try:
        return datetime.fromisoformat(iso.replace("Z", "+00:00"))
    except ValueError:
        return None


def pick_sensors(api: Api, location_id: int, label: str, debug: bool = False) -> tuple[dict[str, int], list[dict]]:
    """All sensors of a location (GET /locations/{id}/sensors); per pm25/pm10 keep the one
    with the most recent datetimeLast (old and new sensors can coexist)."""
    data = api.get(f"/locations/{location_id}/sensors", {"limit": 1000})
    if debug:
        _dump(f"GET /locations/{location_id}/sensors", data)
    detail: list[dict] = []
    for s in data.get("results") or []:
        param = ((s.get("parameter") or {}).get("name") or "").lower()
        if param not in PARAMS:
            continue
        detail.append({"id": s["id"], "parameter": param, "datetime_last_utc": _ts_utc(s.get("datetimeLast"))})
    never = datetime.min.replace(tzinfo=timezone.utc)
    chosen: dict[str, int] = {}
    for param in PARAMS:
        options = [d for d in detail if d["parameter"] == param]
        if options:
            best = max(options, key=lambda d: _parse_utc(d["datetime_last_utc"]) or never)
            chosen[param] = best["id"]
    print(f"  {label} · location {location_id}")
    for d in sorted(detail, key=lambda d: (d["parameter"], d["datetime_last_utc"] or ""), reverse=True):
        mark = "  <- chosen" if chosen.get(d["parameter"]) == d["id"] else ""
        print(f"      sensor {d['id']:>9}  {d['parameter']:<5} last {_ago(d['datetime_last_utc'])}{mark}")
    if not detail:
        print("      (no pm25/pm10 sensors)")
    return chosen, detail


def match_locations(api: Api, debug_code: str | None = None) -> dict:
    mapping: dict = {}
    print("Sensors per matched location (pm25/pm10 only):")
    for st in STATIONS:
        data = api.get("/locations", {"coordinates": f"{st.lat},{st.lon}", "radius": SEARCH_RADIUS_M, "limit": 100})
        candidates = [loc for loc in data.get("results") or [] if _sensors(loc)]
        if not candidates:
            mapping[st.code] = None
            print(f"  {st.name} · no OpenAQ location with PM sensors within {SEARCH_RADIUS_M} m")
            continue
        best = max(candidates, key=lambda loc: _score(st, loc)[0])
        score, dist = _score(st, best)
        sensors, detail = pick_sensors(api, best["id"], st.name, debug=st.code == debug_code)
        mapping[st.code] = {
            "location_id": best["id"],
            "name": best.get("name"),
            "provider": (best.get("provider") or {}).get("name"),
            "owner": (best.get("owner") or {}).get("name"),
            "is_monitor": best.get("isMonitor"),
            "distance_m": round(dist),
            "score": round(score, 1),
            "sensors": sensors or _sensors(best),
            "sensor_detail": detail,
            "datetime_last_utc": _last_utc(best),
            "name_matched": _name_matches(st, best),
        }
    LOCATIONS_CACHE.parent.mkdir(parents=True, exist_ok=True)
    LOCATIONS_CACHE.write_text(
        json.dumps({"matched_at": datetime.now(timezone.utc).isoformat(), "stations": mapping}, indent=2), encoding="utf-8"
    )
    return mapping


def load_locations(api: Api, refresh: bool, debug_code: str | None = None) -> dict:
    if not refresh and LOCATIONS_CACHE.exists():
        try:
            cached = json.loads(LOCATIONS_CACHE.read_text(encoding="utf-8"))["stations"]
            # Caches written before sensor selection existed lack sensor_detail: redo them.
            if all(st.code in cached for st in STATIONS) and all(v is None or "sensor_detail" in v for v in cached.values()):
                return cached
        except (OSError, ValueError, KeyError):
            pass
    print("Matching stations to OpenAQ locations ...")
    return match_locations(api, debug_code)


# --- Hourly data -------------------------------------------------------------------

PAGE_LIMIT = 1000
MAX_PAGES = 30


def _fmt_utc(dt: datetime) -> str:
    """UTC ISO 8601 with Z, e.g. 2026-11-29T08:00:00Z (the format OpenAQ v3 expects)."""
    return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _dump(title: str, data: dict, limit: int = 4000) -> None:
    text = json.dumps(data, indent=2, default=str)
    more = " ...(truncated)" if len(text) > limit else ""
    print(f"\n----- DEBUG {title} -----\n{text[:limit]}{more}\n----- end -----\n")


def _paged(api: Api, path: str, start: datetime, end: datetime, debug: bool) -> list[dict]:
    """All results for the window, paging with limit=1000 until a short page."""
    params = {"datetime_from": _fmt_utc(start), "datetime_to": _fmt_utc(end), "limit": PAGE_LIMIT}
    out: list[dict] = []
    for page in range(1, MAX_PAGES + 1):
        data = api.get(path, {**params, "page": page})
        if debug and page == 1:
            _dump(f"GET {path} {params}", data)
        results = data.get("results") or []
        out.extend(results)
        if len(results) < PAGE_LIMIT:
            break
    return out


def _to_ist(iso: str) -> pd.Timestamp:
    return pd.Timestamp(iso).tz_convert(IST).tz_localize(None)


def fetch_sensor_hours(api: Api, sensor_id: int, start: datetime, end: datetime, label: str = "", debug: bool = False) -> pd.Series:
    """Hourly mean concentration, indexed by naive IST hour-ending timestamps.

    /sensors/{id}/hours first. If it returns nothing for the window, fall back to
    /sensors/{id}/measurements and average into hour-ending IST bins ([13:00, 14:00) ->
    14:00), the same binning as the 2024–25 data in clean.py.
    """
    rows = _paged(api, f"/sensors/{sensor_id}/hours", start, end, debug)
    values: dict[pd.Timestamp, float] = {}
    for r in rows:
        to = _ts_utc((r.get("period") or {}).get("datetimeTo"))
        v = r.get("value")
        if to is None or v is None or v < 0:
            continue
        # UTC-aligned hours end at :30 IST; floor to the IST hour so no label is in the future.
        values[_to_ist(to).floor("h")] = float(v)
    if values:
        print(f"      {label:<20} sensor {sensor_id:>9}  /hours {len(rows):>5} rows -> {len(values):>4} hours")
        return pd.Series(values, dtype=float).sort_index()

    raw = _paged(api, f"/sensors/{sensor_id}/measurements", start, end, debug)
    stamps, vals = [], []
    for r in raw:
        period = r.get("period") or {}
        at = _ts_utc(period.get("datetimeFrom")) or _ts_utc(period.get("datetimeTo"))
        v = r.get("value")
        if at is None or v is None or v < 0:
            continue
        stamps.append(_to_ist(at))
        vals.append(float(v))
    series = pd.Series(vals, index=pd.DatetimeIndex(stamps), dtype=float).sort_index()
    series = series[~series.index.duplicated(keep="first")]
    hourly = series.resample("h", closed="left", label="right").mean().dropna() if len(series) else series
    print(f"      {label:<20} sensor {sensor_id:>9}  /hours 0 rows; /measurements {len(raw):>5} rows -> {len(hourly):>4} hours")
    return hourly


def fetch_station(api: Api, st: MlStation, loc: dict, start: datetime, end: datetime, debug: bool = False) -> pd.DataFrame:
    sensors = loc.get("sensors") or {}
    series = {
        p: fetch_sensor_hours(api, sid, start, end, label=f"{st.name} {p}", debug=debug and i == 0)
        for i, (p, sid) in enumerate(sensors.items())
    }
    if not series or all(s.empty for s in series.values()):
        return pd.DataFrame()
    idx = pd.DatetimeIndex(sorted(set().union(*(s.index for s in series.values() if not s.empty))))
    conc = pd.DataFrame(index=idx)
    for p in PARAMS:
        conc[p] = series[p].reindex(idx) if p in series else float("nan")
    aqi = aqi_from_pm(conc["pm25"], conc["pm10"])
    df = pd.DataFrame({
        "ts_ist": conc.index,
        "aqi": aqi.round().to_numpy(),
        "pm25": conc["pm25"].round(1).to_numpy(),
        "pm10": conc["pm10"].round(1).to_numpy(),
    })
    return df.dropna(subset=["aqi"])


# --- Run -----------------------------------------------------------------------------

def run(refresh_locations: bool = False, verbose: bool = True, debug_code: str | None = None) -> tuple[pd.DataFrame, dict]:
    """Fetch, save and return (live AQI frame, status dict). Used by the CLI and scheduler.

    debug_code: print the raw first API responses for that one station.
    """
    api = Api(_api_key())
    try:
        locations = load_locations(api, refresh_locations, debug_code)
        now = datetime.now(timezone.utc)
        start = now - timedelta(days=HISTORY_DAYS)
        now_ist = pd.Timestamp(now).tz_convert(IST).tz_localize(None).floor("h")

        frames, status = [], {}
        print(f"Fetching {_fmt_utc(start)} -> {_fmt_utc(now)} (UTC), per sensor:")
        for st in STATIONS:
            loc = locations.get(st.code)
            df = fetch_station(api, st, loc, start, now, debug=st.code == debug_code) if loc else pd.DataFrame()
            if df.empty:
                state, last = "no_data", None
            else:
                df.insert(0, "station_code", st.code)
                frames.append(df)
                last = df["ts_ist"].max()
                state = "live" if now_ist - last <= pd.Timedelta(hours=STALE_AFTER_HOURS) else "stale"
            status[st.code] = {
                "status": state,
                "last_ts_ist": last.isoformat() if last is not None else None,
                "rows": int(len(df)),
                "location": loc,
            }
    finally:
        api.close()

    cols = ["station_code", "ts_ist", "aqi", "pm25", "pm10"]
    out = pd.concat(frames, ignore_index=True) if frames else pd.DataFrame(columns=cols)
    out = out.drop_duplicates(["station_code", "ts_ist"]).sort_values(["station_code", "ts_ist"]).reset_index(drop=True)
    out["station_code"] = out["station_code"].astype("string")
    out["ts_ist"] = pd.to_datetime(out["ts_ist"])
    out["aqi"] = out["aqi"].astype(float).clip(upper=AQI_CAP)
    out["source"] = "openaq"
    out["is_capped"] = out["aqi"] >= AQI_CAP

    PROCESSED_DIR.mkdir(parents=True, exist_ok=True)
    out.to_parquet(OUTPUT, index=False)
    STATUS_OUTPUT.write_text(
        json.dumps({"fetched_at": datetime.now(timezone.utc).isoformat(), "stations": status}, indent=2, default=str),
        encoding="utf-8",
    )
    if verbose:
        print_table(status)
        print(f"\nWrote {OUTPUT}  ({len(out):,} rows, {api.calls} API calls)")
    # Verify logged live forecasts whose target hour now has a reading (best-effort:
    # the ingest still works without a database).
    try:
        from ml.inference.forecast_log import verify_from_live_file

        verify_from_live_file(verbose)
    except Exception as exc:  # noqa: BLE001
        if verbose:
            print(f"forecast_log not verified ({type(exc).__name__}: {exc})")
    return out, status


def _ago(iso: str | None) -> str:
    if not iso:
        return "—"
    dt = datetime.fromisoformat(iso.replace("Z", "+00:00"))
    hours = (datetime.now(timezone.utc) - dt).total_seconds() / 3600
    local = dt.astimezone(IST).strftime("%d %b %H:%M")
    return f"{local} IST ({hours:.0f} h ago)"


def print_table(status: dict) -> None:
    print(f"\n{'station':<14}{'OpenAQ location':<42}{'id':>9}{'dist m':>8}  {'sensors':<11}{'last update':<28}{'rows':>5}  status")
    for st in STATIONS:
        s = status[st.code]
        loc = s["location"]
        if not loc:
            print(f"{st.name:<14}{'(no OpenAQ location within 3 km)':<42}{'—':>9}{'—':>8}  {'—':<11}{'—':<28}{0:>5}  no_data")
            continue
        flag = "" if loc.get("name_matched") else "  ! name does not match — check"
        sensors = "+".join(k for k in PARAMS if k in (loc.get("sensors") or {})) or "—"
        name = (loc.get("name") or "?")[:40]
        print(f"{st.name:<14}{name:<42}{loc['location_id']:>9}{loc['distance_m']:>8}  {sensors:<11}"
              f"{_ago(loc.get('datetime_last_utc')):<28}{s['rows']:>5}  {s['status']}{flag}")
    print(f"'stale' = no data in the last {STALE_AFTER_HOURS} h. Location matches are cached in {LOCATIONS_CACHE}.")


def main() -> None:
    parser = argparse.ArgumentParser(description="Fetch live hourly AQI from OpenAQ v3.")
    parser.add_argument("--refresh-locations", action="store_true", help="re-match stations to OpenAQ locations + sensors")
    parser.add_argument(
        "--debug", nargs="?", const="anand_vihar", metavar="STATION_CODE",
        help="print the raw first API responses for one station (default: anand_vihar)",
    )
    args = parser.parse_args()
    if args.debug and args.debug not in {st.code for st in STATIONS}:
        parser.error(f"--debug: unknown station code {args.debug!r} (one of: {', '.join(st.code for st in STATIONS)})")
    run(refresh_locations=args.refresh_locations, debug_code=args.debug)


if __name__ == "__main__":
    main()
