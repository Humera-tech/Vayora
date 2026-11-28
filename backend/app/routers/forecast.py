"""Router: GET /forecast/{station_id} (latest 72h forecast + summary) and its reading history.

Both are anchored to the forecast's issued_at (or "now" when a station has no forecast),
so a replayed past forecast behaves exactly like a live one, plus `actuals`.
"""
from datetime import datetime, timedelta, timezone
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, status

from app.core.aqi import aqi_category
from app.core.deps import CurrentUser, DbSession
from app.models.reading import Reading
from app.models.station import Station
from app.schemas.forecast import ForecastResponse, ReadingOut
from app.services.forecast_service import (
    FORECAST_SPAN,
    build_summary,
    forecast_mode,
    latest_forecast,
    latest_issue_time,
    latest_readings,
    readings_between,
    station_out,
    to_points,
)

router = APIRouter(prefix="/forecast", tags=["forecast"])

STATION_NOT_FOUND = "Station not found."


def _get_station(db: DbSession, station_id: int) -> Station:
    station = db.get(Station, station_id)
    if station is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=STATION_NOT_FOUND)
    return station


@router.get("/{station_id}", response_model=ForecastResponse)
def get_forecast(station_id: int, db: DbSession, _user: CurrentUser) -> ForecastResponse:
    station = _get_station(db, station_id)
    reading = latest_readings(db, [station_id]).get(station_id)
    issued_at, rows = latest_forecast(db, station_id)
    points = to_points(rows)
    actuals = (
        readings_between(db, station_id, issued_at, issued_at + FORECAST_SPAN, include_start=False)
        if issued_at is not None
        else []
    )
    return ForecastResponse(
        station=station_out(station, reading),
        issued_at=issued_at,
        mode=forecast_mode(issued_at, actuals),
        points=points,
        summary=build_summary(points, reading.aqi if reading else None),
        actuals=[_reading_out(r) for r in actuals],
    )


@router.get("/{station_id}/history", response_model=list[ReadingOut])
def get_history(
    station_id: int,
    db: DbSession,
    _user: CurrentUser,
    hours: Annotated[int, Query(ge=1, le=168)] = 24,
) -> list[ReadingOut]:
    """Readings in the `hours` before the latest forecast issue (or before now)."""
    _get_station(db, station_id)
    anchor = latest_issue_time(db, station_id) or datetime.now(timezone.utc)
    rows = readings_between(db, station_id, anchor - timedelta(hours=hours), anchor, include_start=True)
    return [_reading_out(r) for r in rows]


def _reading_out(r: Reading) -> ReadingOut:
    return ReadingOut(ts=r.ts, aqi=r.aqi, pm25=r.pm25, pm10=r.pm10, category=aqi_category(r.aqi))
