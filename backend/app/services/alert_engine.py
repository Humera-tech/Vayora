"""Alert engine: early warnings derived from each station's latest forecast.

An hour is "alerting" when P(Severe) >= 0.5 or P(Very Poor or worse) >= 0.6. Each run of
consecutive alerting hours becomes ONE alert (so a Severe peak inside a Very Poor spell
is not split into three cards):
- category "Severe" if any hour in the run has P(Severe) >= 0.5, otherwise "Very Poor";
- max_probability = the highest P(Severe) (Severe) or P(Very Poor+) (Very Poor) in the run;
- end is exclusive (one hour after the last alerting hour).
Only alerts that haven't ended by the reference time are returned: the issue time in a
replay, otherwise now. Stale / no-data stations (live pipeline) never alert.
"""
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.station import INACTIVE_STATUSES, Station
from app.services.forecast_service import FORECAST_SPAN, forecast_mode, latest_forecast, readings_between

SEVERE_PROB = 0.5
VERY_POOR_PROB = 0.6
HOUR = timedelta(hours=1)


def _runs(rows: list) -> list[list]:
    runs: list[list] = []
    current: list = []
    for r in rows:
        alerting = r.prob_severe >= SEVERE_PROB or r.prob_very_poor >= VERY_POOR_PROB
        if alerting and (not current or r.target_ts - current[-1].target_ts <= HOUR):
            current.append(r)
            continue
        if current:
            runs.append(current)
        current = [r] if alerting else []
    if current:
        runs.append(current)
    return runs


def generate_alerts(db: Session) -> dict:
    alerts: list[dict] = []
    modes: set[str] = set()
    issued: list[datetime] = []
    now = datetime.now(timezone.utc)

    for s in db.scalars(select(Station).order_by(Station.name)):
        if s.data_status in INACTIVE_STATUSES:
            continue
        issued_at, rows = latest_forecast(db, s.id)
        if issued_at is None or not rows:
            continue
        actuals = readings_between(db, s.id, issued_at, issued_at + FORECAST_SPAN, include_start=False)
        mode = forecast_mode(issued_at, actuals)
        modes.add(mode)
        issued.append(issued_at)
        reference = issued_at if mode == "replay" else max(issued_at, now)

        for run in _runs(rows):
            start, end = run[0].target_ts, run[-1].target_ts + HOUR
            if end <= reference:
                continue
            severe = any(r.prob_severe >= SEVERE_PROB for r in run)
            peak = max(run, key=lambda r: r.p50)
            alerts.append({
                "id": f"{s.code}-{start.isoformat()}",
                "station": {"id": s.id, "code": s.code, "name": s.name},
                "category": "Severe" if severe else "Very Poor",
                "start": start,
                "end": end,
                "max_probability": round(max(r.prob_severe if severe else r.prob_very_poor for r in run), 3),
                "peak_p50": round(peak.p50, 1),
                "peak_time": peak.target_ts,
                "issued_at": issued_at,
                "mode": mode,
            })

    alerts.sort(key=lambda a: (a["start"], a["category"] != "Severe", a["station"]["name"]))
    return {
        "issued_at": max(issued) if issued else None,
        "mode": "replay" if "replay" in modes else "live",
        "alerts": alerts,
    }
