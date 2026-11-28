"""Router: GET /stations (latest AQI per station) and GET /stations/overview (dashboard tiles)."""
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter
from sqlalchemy import select

from app.core.deps import CurrentUser, DbSession
from app.models.station import Station
from app.schemas.station import SparkPoint, StationOut, StationOverview
from app.services.forecast_service import (
    FORECAST_SPAN,
    forecast_mode,
    latest_forecast,
    latest_readings,
    readings_between,
    station_out,
)

router = APIRouter(prefix="/stations", tags=["stations"])

SPARK_HOURS = 24


@router.get("", response_model=list[StationOut])
def list_stations(db: DbSession, _user: CurrentUser) -> list[StationOut]:
    stations = db.scalars(select(Station).order_by(Station.name)).all()
    latest = latest_readings(db)
    return [station_out(s, latest.get(s.id)) for s in stations]


@router.get("/overview", response_model=list[StationOverview])
def stations_overview(db: DbSession, _user: CurrentUser) -> list[StationOverview]:
    """Per station: latest AQI, the 24 h before the forecast issue and the first 24 h of P50.

    Anchored to each station's issued_at (or now), like the forecast endpoints, so it
    works the same for live data and replays.
    """
    stations = db.scalars(select(Station).order_by(Station.name)).all()
    latest = latest_readings(db)
    out: list[StationOverview] = []
    for s in stations:
        issued_at, rows = latest_forecast(db, s.id)
        anchor = issued_at or datetime.now(timezone.utc)
        history = readings_between(db, s.id, anchor - timedelta(hours=SPARK_HOURS), anchor, include_start=True)
        actuals = (
            readings_between(db, s.id, issued_at, issued_at + FORECAST_SPAN, include_start=False)
            if issued_at is not None
            else []
        )
        out.append(
            StationOverview(
                station=station_out(s, latest.get(s.id)),
                issued_at=issued_at,
                mode=forecast_mode(issued_at, actuals),
                history=[SparkPoint(ts=r.ts, aqi=r.aqi) for r in history],
                forecast=[SparkPoint(ts=r.target_ts, aqi=r.p50) for r in rows[:SPARK_HOURS]],
            )
        )
    return out
