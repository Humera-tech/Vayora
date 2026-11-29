"""Router: GET /exposure?station_id=&profile= — personal pollution exposure, last/next 24 h."""
from datetime import datetime
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Query, status
from pydantic import BaseModel

from app.core.deps import CurrentUser, DbSession
from app.models.station import Station
from app.services.exposure_service import exposure

router = APIRouter(prefix="/exposure", tags=["exposure"])

Profile = Literal["office", "student", "outdoor", "sensitive"]


class ExposureBlock(BaseModel):
    avg_aqi: float | None
    category: str | None
    hours: dict[str, int]  # every CPCB category, in order Good → Severe
    hours_total: int
    outdoor_exposure: float | None  # avg AQI x outdoor hours (AQI-hours)


class NextBlock(ExposureBlock):
    peak_aqi: float | None
    peak_time: datetime | None


class Dominant(BaseModel):
    category: str
    hours: int


class Cigarettes(BaseModel):
    value: float
    pm25_mean: float
    hours: int  # hours with measured PM2.5 in the last 24 h


class Tip(BaseModel):
    kind: Literal["best_time", "mask", "purifier", "windows"]
    text: str
    link: str | None


class ProfileInfo(BaseModel):
    id: Profile
    label: str
    outdoor_hours: int


class StationRef(BaseModel):
    id: int
    name: str


class ExposureOut(BaseModel):
    station: StationRef
    inactive: bool  # stale / no recent data
    mode: Literal["live", "replay"]
    issued_at: datetime | None
    reference_time: datetime
    profile: Profile
    profile_label: str
    outdoor_hours: int
    last24: ExposureBlock
    next24: NextBlock
    prev24_avg_aqi: float | None
    change_vs_yesterday_pct: float | None
    dominant: Dominant | None
    cigarettes: Cigarettes | None  # rough estimate for awareness only
    tips: list[Tip]
    profiles: list[ProfileInfo]


@router.get("", response_model=ExposureOut)
def get_exposure(
    db: DbSession,
    _user: CurrentUser,
    station_id: Annotated[int, Query()],
    profile: Annotated[Profile, Query()] = "office",
) -> dict:
    station = db.get(Station, station_id)
    if station is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Station not found.")
    return exposure(db, station, profile)
