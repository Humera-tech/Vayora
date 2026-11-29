"""Router: GET /route/compare — route alternatives ranked by estimated pollution exposure."""
from datetime import datetime
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel

from app.core.deps import CurrentUser, DbSession
from app.services.route_service import NoAqiData, RouteError, compare_routes

router = APIRouter(prefix="/route", tags=["route"])


class RouteOption(BaseModel):
    id: int
    geometry: list[list[float]]  # [[lat, lon], ...]
    distance_m: int
    duration_s: int
    avg_aqi: float
    category: str | None
    max_aqi: float  # highest segment AQI along the trip
    minutes_by_category: dict[str, float]  # trip minutes per AQI category
    exposure: float  # AQI x minutes
    exposure_index: float  # AQI-hours
    pct_less_than_fastest: float
    extra_min_vs_fastest: float
    is_fastest: bool
    is_cleanest: bool


class DepartTip(BaseModel):
    depart_in_h: int
    depart_at: datetime
    pct_less: float
    avg_aqi: float
    category: str


class RouteCompareOut(BaseModel):
    mode: Literal["live", "replay"]
    issued_at: datetime | None
    reference_time: datetime
    depart_in_h: int
    depart_at: datetime
    travel_mode: Literal["walk", "bike", "drive"]
    fallback: bool  # OSRM failed: one straight-line estimate
    error: str | None
    notes: list[str]
    routes: list[RouteOption]  # cleanest first
    tip: DepartTip | None


@router.get("/compare", response_model=RouteCompareOut)
def get_route_compare(
    db: DbSession,
    _user: CurrentUser,
    from_lat: Annotated[float, Query(ge=-90, le=90)],
    from_lon: Annotated[float, Query(ge=-180, le=180)],
    to_lat: Annotated[float, Query(ge=-90, le=90)],
    to_lon: Annotated[float, Query(ge=-180, le=180)],
    mode: Annotated[Literal["walk", "bike", "drive"], Query()] = "walk",
    depart_in_h: Annotated[int, Query(ge=0, le=71)] = 0,
) -> dict:
    """depart_in_h: hours after "now" (the issue time in a replay, the clock in live mode)."""
    try:
        return compare_routes(db, (from_lat, from_lon), (to_lat, to_lon), mode, depart_in_h)
    except RouteError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except NoAqiData as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
