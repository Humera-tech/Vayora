"""Router: SOS alerts, mounted under /api.

POST /sos          build the alert (location + nearby AQI) and return WhatsApp/SMS links
                   so the user sends it from their own phone. 1 per 60 s per user.
GET  /sos/history  the user's latest 20 alerts.
"""
from datetime import datetime, timedelta, timezone
from urllib.parse import quote

from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select

from app.core.aqi import aqi_category
from app.core.deps import CurrentUser, DbSession
from app.models.sos import SosEvent, TrustedContact
from app.models.station import Station
from app.models.user import User
from app.schemas.sos import ShareLink, SosHistoryItem, SosRequest, SosResponse, StationRef
from app.services.complaint_service import nearest_station  # within 25 km
from app.services.forecast_service import latest_readings  # "current" respects replay mode

router = APIRouter(prefix="/sos", tags=["sos"])

COOLDOWN = timedelta(seconds=60)
HISTORY_LIMIT = 20
IST = timezone(timedelta(hours=5, minutes=30))


def build_message(
    name: str, lat: float | None, lon: float | None, aqi: int | None, category: str | None, note: str | None, now: datetime
) -> str:
    location = (
        f"Location: https://maps.google.com/?q={lat:.6f},{lon:.6f} ."
        if lat is not None and lon is not None
        else "Location unavailable."
    )
    nearby = f"Nearby AQI: {aqi} ({category})." if aqi is not None else "Nearby AQI: unavailable."
    sent = now.astimezone(IST).strftime("%d %b %Y, %H:%M")
    text = f"SOS from {name}. I need help. {location} {nearby} Sent via Vayora at {sent} IST."
    return f"{text} Note: {note}" if note else text


@router.post("", response_model=SosResponse, status_code=status.HTTP_201_CREATED)
def send_sos(body: SosRequest, db: DbSession, user: CurrentUser) -> SosResponse:
    if (body.lat is None) != (body.lon is None):
        raise HTTPException(status_code=422, detail="Send both lat and lon, or neither.")

    # Serialise this user's SOS requests so the cooldown can't be raced.
    db.execute(select(User.id).where(User.id == user.id).with_for_update())
    now = datetime.now(timezone.utc)
    last = db.scalar(select(SosEvent.created_at).where(SosEvent.user_id == user.id).order_by(SosEvent.created_at.desc()).limit(1))
    if last is not None and now - last < COOLDOWN:
        wait = max(1, int((COOLDOWN - (now - last)).total_seconds() + 0.999))
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"An SOS was just sent. You can send another in {wait} seconds.",
            headers={"Retry-After": str(wait)},
        )

    station: Station | None = None
    aqi: int | None = None
    if body.lat is not None and body.lon is not None:
        station = nearest_station(db, body.lat, body.lon)
        if station is not None:
            reading = latest_readings(db, [station.id]).get(station.id)
            aqi = reading.aqi if reading else None
    category = aqi_category(aqi) if aqi is not None else None
    message = build_message(user.full_name, body.lat, body.lon, aqi, category, body.note, now)

    contacts = list(db.scalars(select(TrustedContact).where(TrustedContact.user_id == user.id).order_by(TrustedContact.created_at)))
    event = SosEvent(
        user_id=user.id,
        lat=body.lat,
        lon=body.lon,
        accuracy_m=body.accuracy_m,
        nearest_station_id=station.id if station else None,
        aqi_at_location=aqi,
        message=message,
        status="prepared",  # the user sends it via the WhatsApp/SMS links
    )
    db.add(event)
    db.commit()  # records the event and releases the lock
    db.refresh(event)

    encoded = quote(message, safe="")
    return SosResponse(
        id=event.id,
        message=message,
        whatsapp_links=[ShareLink(name=c.name, url=f"https://wa.me/{c.phone.lstrip('+')}?text={encoded}") for c in contacts],
        sms_links=[ShareLink(name=c.name, url=f"sms:{c.phone}?body={encoded}") for c in contacts],
        location_included=body.lat is not None,
        nearest_station=StationRef(id=station.id, name=station.name) if station else None,
        aqi=aqi,
        category=category,
        created_at=event.created_at,
    )


@router.get("/history", response_model=list[SosHistoryItem])
def sos_history(db: DbSession, user: CurrentUser) -> list[SosHistoryItem]:
    events = db.scalars(
        select(SosEvent).where(SosEvent.user_id == user.id).order_by(SosEvent.created_at.desc()).limit(HISTORY_LIMIT)
    ).all()
    ids = {e.nearest_station_id for e in events if e.nearest_station_id is not None}
    names = dict(db.execute(select(Station.id, Station.name).where(Station.id.in_(ids))).all()) if ids else {}
    return [
        SosHistoryItem(
            id=e.id,
            created_at=e.created_at,
            lat=e.lat,
            lon=e.lon,
            accuracy_m=e.accuracy_m,
            nearest_station=(
                StationRef(id=e.nearest_station_id, name=names[e.nearest_station_id])
                if e.nearest_station_id in names
                else None
            ),
            aqi=e.aqi_at_location,
            category=aqi_category(e.aqi_at_location) if e.aqi_at_location is not None else None,
            message=e.message,
            status=e.status,
        )
        for e in events
    ]
