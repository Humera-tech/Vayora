"""Router: GET /plan/best-times — best and worst windows for an outdoor activity."""
from datetime import datetime
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Query, status
from pydantic import BaseModel

from app.core.deps import CurrentUser, DbSession
from app.models.station import Station
from app.schemas.forecast import ForecastPoint
from app.services.plan_service import best_times

router = APIRouter(prefix="/plan", tags=["plan"])

Activity = Literal["walk", "commute", "kids", "event"]


class PlanWindow(BaseModel):
    start: datetime
    end: datetime
    mean_aqi: float
    category: str
    max_prob_very_poor: float
    max_prob_severe: float
    ok: bool  # mean AQI at or below the activity's threshold


class PlanStation(BaseModel):
    id: int
    name: str


class BestTimesOut(BaseModel):
    station: PlanStation
    issued_at: datetime | None
    mode: Literal["live", "replay"]
    reference_time: datetime
    activity: Activity
    activity_label: str
    duration_h: float
    hours: int
    threshold: int
    advice: str
    daytime_only: bool
    daytime_fallback: bool  # no 06:00–20:00 window in range, so all hours were used
    best: list[PlanWindow]
    worst: PlanWindow | None
    points: list[ForecastPoint]


@router.get("/best-times", response_model=BestTimesOut)
def get_best_times(
    db: DbSession,
    _user: CurrentUser,
    station_id: Annotated[int, Query()],
    duration_h: Annotated[float, Query()] = 1,
    hours: Annotated[int, Query()] = 24,
    activity: Annotated[Activity, Query()] = "walk",
) -> dict:
    if duration_h not in (0.5, 1, 2):
        raise HTTPException(status_code=422, detail="duration_h must be 0.5, 1 or 2.")
    if hours not in (24, 48, 72):
        raise HTTPException(status_code=422, detail="hours must be 24, 48 or 72.")
    station = db.get(Station, station_id)
    if station is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Station not found.")
    return best_times(db, station, duration_h, hours, activity)
