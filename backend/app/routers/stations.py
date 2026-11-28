"""Router: GET /stations — every station with its latest AQI, category and colour."""
from fastapi import APIRouter
from sqlalchemy import select

from app.core.deps import CurrentUser, DbSession
from app.models.station import Station
from app.schemas.station import StationOut
from app.services.forecast_service import latest_readings, station_out

router = APIRouter(prefix="/stations", tags=["stations"])


@router.get("", response_model=list[StationOut])
def list_stations(db: DbSession, _user: CurrentUser) -> list[StationOut]:
    stations = db.scalars(select(Station).order_by(Station.name)).all()
    latest = latest_readings(db)
    return [station_out(s, latest.get(s.id)) for s in stations]
