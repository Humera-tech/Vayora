"""My exposure: the last 24 h of actual readings + the next 24 h of forecast for a station,
personalised by a daily-routine profile.

- "Now" (the anchor) is the latest forecast issue time, else the latest reading. In a
  replay that is the issue time, so "last 24 h" = the 24 readings up to it.
- Hours per AQI category: last 24 h from readings, next 24 h from forecast P50.
- Outdoor exposure = average AQI x the profile's typical outdoor hours (AQI-hours).
- Change vs yesterday: last-24 h average vs the 24 h before that (%).
- Cigarette equivalent (Berkeley Earth rule of thumb, ~22 µg/m³ PM2.5 over 24 h ≈ 1
  cigarette): only when >= 12 of the last 24 h have measured PM2.5. A rough estimate
  for awareness only.
"""
from collections import Counter
from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import Session

from app.core.aqi import CATEGORY_ORDER, aqi_category
from app.models.station import INACTIVE_STATUSES, Station
from app.services.forecast_service import FORECAST_SPAN, forecast_mode, latest_forecast, readings_between
from app.services.plan_service import best_times

DAY = timedelta(hours=24)
IST = timezone(timedelta(hours=5, minutes=30))
PM25_PER_CIGARETTE = 22.0
MIN_PM25_HOURS = 12
MASK_AQI = 300

PROFILES: dict[str, dict] = {
    "office": {"label": "Office worker", "outdoor_h": 2, "plan_activity": "commute"},
    "student": {"label": "Student", "outdoor_h": 3, "plan_activity": "walk"},
    "outdoor": {"label": "Outdoor worker", "outdoor_h": 8, "plan_activity": "walk"},
    "sensitive": {"label": "Elderly / child", "outdoor_h": 4, "plan_activity": "kids"},
}


def _hours_by_category(values: list[float]) -> dict[str, int]:
    counts = Counter(aqi_category(v) for v in values)
    return {c: int(counts.get(c, 0)) for c in CATEGORY_ORDER}


def _avg(values: list[float]) -> float | None:
    return round(sum(values) / len(values), 1) if values else None


def _block(values: list[float], outdoor_h: int) -> dict:
    avg = _avg(values)
    return {
        "avg_aqi": avg,
        "category": aqi_category(avg) if avg is not None else None,
        "hours": _hours_by_category(values),
        "hours_total": len(values),
        "outdoor_exposure": round(avg * outdoor_h, 1) if avg is not None else None,
    }


def _hhmm(ts: datetime) -> str:
    return ts.astimezone(IST).strftime("%a %H:%M")


def _tips(profile: str, nxt_peak: tuple[float, datetime] | None, best: dict | None) -> list[dict]:
    tips: list[dict] = []
    if best:
        span = f"{_hhmm(best['start'])}–{best['end'].astimezone(IST):%H:%M}"
        tips.append({
            "kind": "best_time",
            "text": f"Best time to be outside: {span} (AQI ~{round(best['mean_aqi'])}). See Plan your day for more slots.",
            "link": "/app/plan",
        })
    peak_high = nxt_peak is not None and nxt_peak[0] > MASK_AQI
    mask = (
        f"Wear a well-fitted N95 outdoors: AQI is expected to pass {MASK_AQI} (peak ~{round(nxt_peak[0])} {_hhmm(nxt_peak[1])})."
        if peak_high
        else f"Keep an N95 handy; wear it outdoors whenever AQI is above {MASK_AQI}."
    )
    purifier = "Run an air purifier (HEPA) in the room where you sleep, and keep it on during the worst hours."
    windows = (
        f"Keep windows closed around the peak ({_hhmm(nxt_peak[1])}, AQI ~{round(nxt_peak[0])}); air out when it is cleanest."
        if nxt_peak
        else "Keep windows closed during the evening and night peak hours; air out in the cleanest hours."
    )
    order = {
        "outdoor": [mask, windows, purifier],
        "sensitive": [purifier, windows, mask],
        "student": [mask, windows, purifier],
        "office": [windows, mask, purifier],
    }[profile]
    kinds = {mask: "mask", purifier: "purifier", windows: "windows"}
    for text in order:
        if len(tips) == 3:
            break
        tips.append({"kind": kinds[text], "text": text, "link": None})
    return tips


def exposure(db: Session, station: Station, profile: str) -> dict:
    cfg = PROFILES[profile]
    outdoor_h = cfg["outdoor_h"]
    issued_at, rows = latest_forecast(db, station.id)
    actuals = readings_between(db, station.id, issued_at, issued_at + FORECAST_SPAN, include_start=False) if issued_at else []
    mode = forecast_mode(issued_at, actuals)

    if issued_at is not None:
        anchor = issued_at
    else:
        recent = readings_between(db, station.id, datetime.now(timezone.utc) - 7 * DAY, datetime.now(timezone.utc), include_start=True)
        anchor = recent[-1].ts if recent else datetime.now(timezone.utc)

    last = readings_between(db, station.id, anchor - DAY, anchor, include_start=False)
    prev = readings_between(db, station.id, anchor - 2 * DAY, anchor - DAY, include_start=False)
    nxt = [r for r in rows if anchor < r.target_ts <= anchor + DAY]

    last_block = _block([float(r.aqi) for r in last], outdoor_h)
    next_block = _block([float(r.p50) for r in nxt], outdoor_h)
    peak = max(nxt, key=lambda r: r.p50) if nxt else None
    next_block["peak_aqi"] = round(peak.p50, 1) if peak else None
    next_block["peak_time"] = peak.target_ts if peak else None

    prev_avg = _avg([float(r.aqi) for r in prev])
    change = (
        round((last_block["avg_aqi"] - prev_avg) / prev_avg * 100, 1)
        if prev_avg and last_block["avg_aqi"] is not None
        else None
    )

    dominant = None
    if last_block["hours_total"]:
        cat, hours = max(last_block["hours"].items(), key=lambda kv: (kv[1], CATEGORY_ORDER.index(kv[0])))
        dominant = {"category": cat, "hours": hours}

    pm = [r.pm25 for r in last if r.pm25 is not None and r.pm25 >= 0]
    cigarettes = None
    if len(pm) >= MIN_PM25_HOURS:
        mean = sum(pm) / len(pm)
        cigarettes = {"value": round(mean / PM25_PER_CIGARETTE, 1), "pm25_mean": round(mean, 1), "hours": len(pm)}

    best = None
    if nxt:
        plan = best_times(db, station, 1, 24, cfg["plan_activity"])
        best = plan["best"][0] if plan["best"] else None

    return {
        "station": {"id": station.id, "name": station.name},
        "inactive": station.data_status in INACTIVE_STATUSES,
        "mode": mode,
        "issued_at": issued_at,
        "reference_time": anchor,
        "profile": profile,
        "profile_label": cfg["label"],
        "outdoor_hours": outdoor_h,
        "last24": last_block,
        "next24": next_block,
        "prev24_avg_aqi": prev_avg,
        "change_vs_yesterday_pct": change,
        "dominant": dominant,
        "cigarettes": cigarettes,
        "tips": _tips(profile, (peak.p50, peak.target_ts) if peak else None, best),
        "profiles": [{"id": k, "label": v["label"], "outdoor_hours": v["outdoor_h"]} for k, v in PROFILES.items()],
    }
