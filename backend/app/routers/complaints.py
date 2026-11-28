"""Router: citizen complaints (pollution reports), mounted under /api.

POST /complaints              multipart: type, description, lat, lon, address?, photo
GET  /complaints/mine         the signed-in user's complaints, newest first
GET  /complaints/{id}         owner or admin
GET  /complaints/{id}/photo   owner or admin (photos are never served statically)

Other users get 404 rather than 403, so complaint ids can't be probed.
"""
from typing import Annotated

from fastapi import APIRouter, File, Form, HTTPException, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy import select

from app.core.deps import CurrentUser, DbSession
from app.models.complaint import COMPLAINT_TYPES, Complaint
from app.models.user import User
from app.schemas.complaint import ADDRESS_MAX, DESCRIPTION_MAX, ComplaintOut
from app.services.complaint_service import duplicate_message, find_duplicate, nearest_station, to_out
from app.services.storage_service import (
    delete_photo,
    media_type_for,
    read_photo,
    resolve_photo,
    save_complaint_photo,
)

router = APIRouter(prefix="/complaints", tags=["complaints"])

DESCRIPTION_MIN = 10
NOT_FOUND = "Complaint not found."


def _bad_request(detail: str) -> HTTPException:
    return HTTPException(status_code=422, detail=detail)


def get_visible_complaint(db: DbSession, complaint_id: int, user: User) -> Complaint:
    c = db.get(Complaint, complaint_id)
    if c is None or (c.user_id != user.id and user.role != "admin"):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=NOT_FOUND)
    return c


@router.post("", response_model=ComplaintOut, status_code=status.HTTP_201_CREATED)
async def create_complaint(
    db: DbSession,
    user: CurrentUser,
    type: Annotated[str, Form()],
    description: Annotated[str, Form()],
    lat: Annotated[float, Form()],
    lon: Annotated[float, Form()],
    photo: Annotated[UploadFile, File()],
    address: Annotated[str | None, Form()] = None,
) -> ComplaintOut:
    # --- Validate the fields first (cheap), with messages a person can act on. ---
    if type not in COMPLAINT_TYPES:
        raise _bad_request("Please choose what kind of pollution you saw.")
    description = " ".join(description.split())
    if len(description) < DESCRIPTION_MIN:
        raise _bad_request(f"Please describe what you saw in at least {DESCRIPTION_MIN} characters.")
    if len(description) > DESCRIPTION_MAX:
        raise _bad_request(f"The description must be {DESCRIPTION_MAX} characters or fewer.")
    if not (-90 <= lat <= 90 and -180 <= lon <= 180):
        raise _bad_request("The location is not valid. Please place the pin again.")
    address = " ".join((address or "").split()) or None
    if address and len(address) > ADDRESS_MAX:
        raise _bad_request(f"The address must be {ADDRESS_MAX} characters or fewer.")

    if find_duplicate(db, user.id, type, lat, lon) is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=duplicate_message(type))

    data, ext = await read_photo(photo)
    station = nearest_station(db, lat, lon)
    photo_path = save_complaint_photo(data, ext)

    complaint = Complaint(
        user_id=user.id,
        type=type,
        description=description,
        lat=lat,
        lon=lon,
        address=address,
        nearest_station_id=station.id if station else None,
        photo_path=photo_path,
    )
    db.add(complaint)
    try:
        db.commit()
    except Exception:
        db.rollback()
        delete_photo(photo_path)  # don't leave an orphaned file behind
        raise
    db.refresh(complaint)
    return to_out(db, [complaint])[0]


@router.get("/mine", response_model=list[ComplaintOut])
def my_complaints(db: DbSession, user: CurrentUser) -> list[ComplaintOut]:
    rows = db.scalars(
        select(Complaint).where(Complaint.user_id == user.id).order_by(Complaint.created_at.desc())
    ).all()
    return to_out(db, rows)


@router.get("/{complaint_id}", response_model=ComplaintOut)
def get_complaint(complaint_id: int, db: DbSession, user: CurrentUser) -> ComplaintOut:
    return to_out(db, [get_visible_complaint(db, complaint_id, user)])[0]


@router.get("/{complaint_id}/photo")
def get_complaint_photo(complaint_id: int, db: DbSession, user: CurrentUser) -> FileResponse:
    c = get_visible_complaint(db, complaint_id, user)
    path = resolve_photo(c.photo_path)
    if path is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Photo not found.")
    return FileResponse(
        path,
        media_type=media_type_for(path),
        headers={
            "Cache-Control": "private, max-age=3600",
            "X-Content-Type-Options": "nosniff",
            "Content-Disposition": "inline",
        },
    )
