"""Seed realistic MOCK air-quality data: 10 Delhi stations, 7 days of hourly readings
and one 72-hour hourly forecast issued "now" for each station.

Run from the backend folder:  python -m scripts.seed_mock_data

Re-runnable: stations are upserted by code (so users.home_station_id stays valid) and
their old readings and forecasts are deleted before the new ones are inserted.
Stations that are not in the list below are never touched.

The shape of the data imitates a Delhi winter:
- higher at night / early morning, lowest in the mid-afternoon (IST);
- Anand Vihar and Jahangirpuri worst, Lodhi Road cleanest;
- a slow multi-day "weather" wave shared by every station;
- Anand Vihar has a Severe episode 1.5–3 days ahead; every other station stays below
  Severe on the P50.
Forecast bands widen with horizon; probabilities assume a normal distribution fitted
to P10/P50/P90.
"""
import math
import random
from datetime import datetime, timedelta, timezone

from sqlalchemy import delete, insert, select

from app.core.aqi import AQI_MAX, SEVERE_THRESHOLD, VERY_POOR_THRESHOLD, clip_aqi
from app.core.database import SessionLocal
from app.models.forecast import Forecast
from app.models.reading import Reading
from app.models.station import Station

HISTORY_HOURS = 7 * 24
FORECAST_HOURS = 72
IST = timedelta(hours=5, minutes=30)
Z90 = 1.2815515655446004  # standard-normal 90th percentile

# code, name, lat, lon, agency, base AQI (typical late-November daily mean)
STATIONS: list[tuple[str, str, float, float, str, float]] = [
    ("anand_vihar", "Anand Vihar", 28.6469, 77.3164, "DPCC", 300),
    ("ito", "ITO", 28.6286, 77.2410, "CPCB", 245),
    ("punjabi_bagh", "Punjabi Bagh", 28.6740, 77.1310, "DPCC", 255),
    ("rk_puram", "R.K. Puram", 28.5633, 77.1869, "DPCC", 230),
    ("dwarka_sec8", "Dwarka Sec-8", 28.5710, 77.0719, "DPCC", 220),
    ("rohini", "Rohini", 28.7325, 77.1199, "DPCC", 260),
    ("lodhi_road", "Lodhi Road", 28.5918, 77.2273, "IITM", 170),
    ("mandir_marg", "Mandir Marg", 28.6364, 77.2011, "DPCC", 210),
    ("jahangirpuri", "Jahangirpuri", 28.7328, 77.1706, "DPCC", 290),
    ("okhla_phase2", "Okhla Phase-2", 28.5308, 77.2713, "DPCC", 240),
]
SEVERE_STATION = "anand_vihar"
# Keeps every other station's P50 below Severe, so only one Severe episode exists.
NON_EPISODE_P50_CAP = 390.0
EPISODE_P50_CAP = 475.0  # leaves room for P90 above it after clipping to 500

# CPCB breakpoints: (conc_lo, conc_hi, index_lo, index_hi)
PM25_BREAKPOINTS = [(0, 30, 0, 50), (31, 60, 51, 100), (61, 90, 101, 200),
                    (91, 120, 201, 300), (121, 250, 301, 400), (251, 380, 401, 500)]
PM10_BREAKPOINTS = [(0, 50, 0, 50), (51, 100, 51, 100), (101, 250, 101, 200),
                    (251, 350, 201, 300), (351, 430, 301, 400), (431, 510, 401, 500)]


def ist_hour(ts: datetime) -> float:
    local = ts + IST
    return local.hour + local.minute / 60


def diurnal(ts: datetime) -> float:
    """~1.17 around 05:00 IST, ~0.77 around 15:00, a small evening-traffic bump."""
    h = ist_hour(ts)
    return 1 + 0.20 * math.cos(2 * math.pi * (h - 5) / 24) + 0.06 * math.cos(4 * math.pi * (h - 21) / 24)


def synoptic(hours_from_now: float, phase: float) -> float:
    """Slow ±8% wave (about 4.5 days) standing in for changing wind and mixing height."""
    return 1 + 0.08 * math.sin(2 * math.pi * (hours_from_now + 40 + phase) / (24 * 4.5))


def episode_centre(now: datetime) -> datetime:
    """The first 05:00 IST at least 36 hours from now: the peak of the Severe episode."""
    ts = now + timedelta(hours=36)
    while (ts + IST).hour != 5:
        ts += timedelta(hours=1)
    return ts


def episode(ts: datetime, centre: datetime) -> float:
    """A day-long stagnation build-up with a sharp overnight peak (multiplier, 1 = none)."""
    dt = (ts - centre).total_seconds() / 3600
    return 1 + 0.15 * math.exp(-0.5 * (dt / 18) ** 2) + 0.20 * math.exp(-0.5 * (dt / 6) ** 2)


def expected_aqi(ts: datetime, now: datetime, base: float, phase: float, centre: datetime | None) -> float:
    """The noise-free AQI a station would show at ts (centre is set only for the episode station)."""
    hours = (ts - now).total_seconds() / 3600
    value = base * diurnal(ts) * synoptic(hours, phase)
    if centre is not None:
        value *= episode(ts, centre)
    return value


def inverse_subindex(aqi: float, breakpoints: list[tuple[int, int, int, int]]) -> float:
    """Concentration whose CPCB sub-index equals aqi (piecewise-linear inverse)."""
    for c_lo, c_hi, i_lo, i_hi in breakpoints:
        if aqi <= i_hi:
            return c_lo + (max(aqi, i_lo) - i_lo) * (c_hi - c_lo) / (i_hi - i_lo)
    return float(breakpoints[-1][1])


def prob_above(threshold: float, p10: float, p50: float, p90: float) -> float:
    """P(AQI > threshold) for a normal with mean P50 and sigma taken from the P10–P90 spread."""
    sigma = max((p90 - p10) / (2 * Z90), 1e-6)
    return 0.5 * math.erfc((threshold - p50) / (sigma * math.sqrt(2)))


def seed() -> None:
    rng = random.Random(2026)
    now = datetime.now(timezone.utc).replace(minute=0, second=0, microsecond=0)
    centre = episode_centre(now)
    codes = [s[0] for s in STATIONS]

    with SessionLocal() as db:
        existing = {s.code: s for s in db.scalars(select(Station).where(Station.code.in_(codes)))}
        if existing:
            ids = [s.id for s in existing.values()]
            db.execute(delete(Forecast).where(Forecast.station_id.in_(ids)))
            db.execute(delete(Reading).where(Reading.station_id.in_(ids)))

        stations: dict[str, Station] = {}
        for code, name, lat, lon, agency, _ in STATIONS:
            station = existing.get(code) or Station(code=code)
            station.name, station.lat, station.lon, station.agency = name, lat, lon, agency
            db.add(station)
            stations[code] = station
        db.flush()  # assigns ids to new stations

        readings: list[dict] = []
        forecasts: list[dict] = []
        report: list[str] = []

        for code, name, _, _, _, base in STATIONS:
            sid = stations[code].id
            phase = rng.uniform(-6, 6)
            has_episode = code == SEVERE_STATION

            ep_centre = centre if has_episode else None

            # --- 7 days of hourly readings, ending at `now` (AR(1) noise) ---
            noise = 0.0
            for i in range(HISTORY_HOURS):
                ts = now - timedelta(hours=HISTORY_HOURS - 1 - i)
                noise = 0.8 * noise + rng.gauss(0, 0.045)
                aqi = round(max(15.0, clip_aqi(expected_aqi(ts, now, base, phase, ep_centre) * (1 + noise))))
                pm25 = inverse_subindex(aqi, PM25_BREAKPOINTS) * (1 + rng.gauss(0, 0.04))
                pm10 = inverse_subindex(aqi * rng.uniform(0.8, 0.97), PM10_BREAKPOINTS)
                readings.append(
                    {"station_id": sid, "ts": ts, "aqi": aqi,
                     "pm25": round(max(pm25, 1.0), 1), "pm10": round(max(pm10, 1.0), 1)}
                )
            current = readings[-1]["aqi"]
            anomaly = current - expected_aqi(now, now, base, phase, ep_centre)

            # --- 72 hourly forecast points issued at `now` ---
            cap = EPISODE_P50_CAP if has_episode else NON_EPISODE_P50_CAP
            peak, max_severe = 0.0, 0.0
            for k in range(1, FORECAST_HOURS + 1):
                ts = now + timedelta(hours=k)
                # The current anomaly fades out over the first hours (persistence).
                p50 = min(cap, max(20.0, expected_aqi(ts, now, base, phase, ep_centre) + anomaly * 0.8**k))
                frac = k / FORECAST_HOURS
                lower = p50 * (0.07 + 0.22 * frac)
                upper = p50 * (0.08 + 0.28 * frac)  # pollution errors skew high
                p10 = round(max(0.0, p50 - lower), 1)
                p90 = round(min(float(AQI_MAX), p50 + upper), 1)
                p50 = round(p50, 1)
                pvp = prob_above(VERY_POOR_THRESHOLD, p10, p50, p90)
                psev = prob_above(SEVERE_THRESHOLD, p10, p50, p90)
                forecasts.append(
                    {"station_id": sid, "issued_at": now, "target_ts": ts,
                     "p10": p10, "p50": p50, "p90": p90,
                     "prob_very_poor": round(pvp, 3), "prob_severe": round(psev, 3)}
                )
                peak, max_severe = max(peak, p50), max(max_severe, psev)
            report.append(f"  {name:<15} now {current:>3}   72h peak {peak:>5.0f}   max P(Severe) {max_severe:.0%}")

        db.execute(insert(Reading), readings)
        db.execute(insert(Forecast), forecasts)
        db.commit()

    print(f"Seeded {len(STATIONS)} stations, {len(readings)} readings, {len(forecasts)} forecast points.")
    print(f"Forecast issued at {now.isoformat()} (UTC). Severe episode at {SEVERE_STATION} peaks "
          f"{(centre + IST).strftime('%a %d %b %H:%M')} IST.")
    print("\n".join(report))


if __name__ == "__main__":
    seed()
