"""Complaint helpers: nearest station, duplicate guard and response shaping."""
import math
from collections.abc import Iterable, Sequence
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.complaint import Complaint
from app.models.station import Station
from app.models.user import User
from app.schemas.complaint import AdminComplaintOut, ComplaintOut, ReporterRef, StationRef

EARTH_RADIUS_M = 6_371_000
NEAREST_STATION_MAX_KM = 25  # further than this, a station says little about the spot
DUPLICATE_RADIUS_M = 100
DUPLICATE_WINDOW = timedelta(hours=1)

TYPE_LABELS = {
    "garbage_burning": "garbage burning",
    "construction_dust": "construction dust",
    "industrial_emission": "industrial emission",
    "vehicle_smoke": "vehicle smoke",
    "other": "pollution",
}


def distance_m(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Great-circle distance in metres (haversine)."""
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = p2 - p1, math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * EARTH_RADIUS_M * math.asin(min(1.0, math.sqrt(a)))


def nearest_station(db: Session, lat: float, lon: float) -> Station | None:
    best: tuple[float, Station] | None = None
    for st in db.scalars(select(Station)):
        d = distance_m(lat, lon, st.lat, st.lon)
        if best is None or d < best[0]:
            best = (d, st)
    if best is None or best[0] > NEAREST_STATION_MAX_KM * 1000:
        return None
    return best[1]


def find_duplicate(db: Session, user_id: int, type_: str, lat: float, lon: float) -> Complaint | None:
    """Same user, same type, within DUPLICATE_RADIUS_M, in the last DUPLICATE_WINDOW."""
    since = datetime.now(timezone.utc) - DUPLICATE_WINDOW
    recent = db.scalars(
        select(Complaint).where(
            Complaint.user_id == user_id, Complaint.type == type_, Complaint.created_at >= since
        )
    )
    for c in recent:
        if distance_m(lat, lon, c.lat, c.lon) <= DUPLICATE_RADIUS_M:
            return c
    return None


def duplicate_message(type_: str) -> str:
    return (
        f"You already reported {TYPE_LABELS.get(type_, 'this')} at this spot in the last hour. "
        "You can follow it under My reports."
    )


def _station_names(db: Session, complaints: Iterable[Complaint]) -> dict[int, str]:
    ids = {c.nearest_station_id for c in complaints if c.nearest_station_id is not None}
    if not ids:
        return {}
    return dict(db.execute(select(Station.id, Station.name).where(Station.id.in_(ids))).tuples())


def _fields(c: Complaint, names: dict[int, str]) -> dict:
    sid = c.nearest_station_id
    return {
        "id": c.id,
        "type": c.type,
        "description": c.description,
        "lat": c.lat,
        "lon": c.lon,
        "address": c.address,
        "nearest_station": StationRef(id=sid, name=names[sid]) if sid is not None and sid in names else None,
        "status": c.status,
        "admin_note": c.admin_note,
        "created_at": c.created_at,
        "updated_at": c.updated_at,
        "photo_url": f"/complaints/{c.id}/photo",
    }


def to_out(db: Session, complaints: Sequence[Complaint]) -> list[ComplaintOut]:
    names = _station_names(db, complaints)
    return [ComplaintOut(**_fields(c, names)) for c in complaints]


def to_admin_out(db: Session, complaints: Sequence[Complaint]) -> list[AdminComplaintOut]:
    names = _station_names(db, complaints)
    user_ids = {c.user_id for c in complaints}
    users = {u.id: u for u in db.scalars(select(User).where(User.id.in_(user_ids)))} if user_ids else {}
    return [
        AdminComplaintOut(
            **_fields(c, names),
            reporter=ReporterRef(id=c.user_id, full_name=users[c.user_id].full_name, email=users[c.user_id].email),
        )
        for c in complaints
    ]
