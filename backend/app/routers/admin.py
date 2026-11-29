"""Router: admin endpoints, mounted under /api. Every route requires role = admin.

GET   /admin/complaints?status=&type=   newest first
GET   /admin/complaints/summary         counts by status
PATCH /admin/complaints/{id}            {status, admin_note?}
POST  /admin/refresh-forecast           start a live refresh (OpenAQ + forecast) now
GET   /admin/refresh-forecast           status of the last / current refresh
GET   /admin/grap                       GRAP countdown (city-wide stage, 72 h)
GET   /admin/hotspots                   stations ranked by risk + nearby complaints

TODO (later phase): GET /admin/ward-risk.
"""
from typing import Annotated

from datetime import datetime

from fastapi import APIRouter, HTTPException, Query, status
from pydantic import BaseModel
from sqlalchemy import func, select

from app.core.deps import AdminUser, DbSession
from app.models.complaint import COMPLAINT_STATUSES, Complaint
from app.schemas.complaint import AdminComplaintOut, ComplaintStatus, ComplaintType, ComplaintUpdate
from app.scheduler.jobs import refresh_status, trigger_refresh
from app.services.complaint_service import to_admin_out
from app.services.municipal_service import grap, hotspots

router = APIRouter(prefix="/admin", tags=["admin"])


@router.get("/complaints", response_model=list[AdminComplaintOut])
def list_complaints(
    db: DbSession,
    _admin: AdminUser,
    status_: Annotated[ComplaintStatus | None, Query(alias="status")] = None,
    type_: Annotated[ComplaintType | None, Query(alias="type")] = None,
    limit: Annotated[int, Query(ge=1, le=500)] = 200,
) -> list[AdminComplaintOut]:
    query = select(Complaint).order_by(Complaint.created_at.desc()).limit(limit)
    if status_ is not None:
        query = query.where(Complaint.status == status_)
    if type_ is not None:
        query = query.where(Complaint.type == type_)
    return to_admin_out(db, db.scalars(query).all())


@router.get("/complaints/summary", response_model=dict[str, int])
def complaints_summary(db: DbSession, _admin: AdminUser) -> dict[str, int]:
    counts = dict(db.execute(select(Complaint.status, func.count()).group_by(Complaint.status)).all())
    out = {s: int(counts.get(s, 0)) for s in COMPLAINT_STATUSES}
    out["total"] = sum(out.values())
    return out


@router.patch("/complaints/{complaint_id}", response_model=AdminComplaintOut)
def update_complaint(complaint_id: int, body: ComplaintUpdate, db: DbSession, _admin: AdminUser) -> AdminComplaintOut:
    c = db.get(Complaint, complaint_id)
    if c is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Complaint not found.")
    c.status = body.status
    if "admin_note" in body.model_fields_set:  # an omitted note keeps the old one; null clears it
        c.admin_note = body.admin_note
    db.commit()
    db.refresh(c)
    return to_admin_out(db, [c])[0]


# --- Live data refresh -----------------------------------------------------------------

class RefreshStatus(BaseModel):
    running: bool
    trigger: str | None
    last_started: datetime | None
    last_finished: datetime | None
    last_ok: bool | None
    last_message: str | None
    issued_at: str | None
    scheduled: bool  # true when LIVE_MODE=true (hourly at :10 IST)
    next_run: datetime | None


@router.get("/refresh-forecast", response_model=RefreshStatus)
def get_refresh_status(_admin: AdminUser) -> dict:
    return refresh_status()


@router.post("/refresh-forecast", response_model=RefreshStatus, status_code=status.HTTP_202_ACCEPTED)
def refresh_forecast(_admin: AdminUser) -> dict:
    """Fetch live OpenAQ data and issue a new forecast in the background (takes ~1 min)."""
    if not trigger_refresh():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="A refresh is already running.")
    return {**refresh_status(), "running": True}


# --- Municipal console: GRAP countdown + hotspots -------------------------------------

class GrapHour(BaseModel):
    target_ts: datetime
    mean_p50: float  # city-wide mean P50 over active stations
    stage: str | None  # "I".."IV" or null (below Stage I)
    prob: dict[str, float]  # P(city mean > stage threshold)
    stations: int


class GrapEscalation(BaseModel):
    stage: str
    threshold: int  # stage applies above this AQI
    likely_at: datetime | None  # first hour with P >= 0.5
    hours_until: int | None
    prob_at: float | None
    max_prob: float | None
    max_prob_at: datetime | None
    above_current: bool


class GrapCurrent(BaseModel):
    city_aqi: float | None
    category: str | None
    stage: str | None
    stations: int


class GrapPeak(BaseModel):
    target_ts: datetime
    mean_p50: float
    stage: str | None


class GrapDriver(BaseModel):
    station_id: int
    name: str
    p50_at_peak: float
    above_city: float
    max_p50_72h: float
    max_prob_severe: float


class GrapThreshold(BaseModel):
    stage: str
    above: int


class GrapOut(BaseModel):
    mode: str
    issued_at: datetime | None
    reference_time: datetime
    thresholds: list[GrapThreshold]
    measures: dict[str, list[str]]
    current: GrapCurrent
    next: GrapEscalation | None  # next stage above the current one that is likely
    escalations: list[GrapEscalation]
    peak: GrapPeak | None
    hours: list[GrapHour]
    drivers: list[GrapDriver]


class HotspotComplaints(BaseModel):
    total: int
    open: int
    by_type: dict[str, int]
    by_status: dict[str, int]


class Hotspot(BaseModel):
    rank: int
    station_id: int
    name: str
    lat: float
    lon: float
    aqi_now: int | None
    peak_p50: float | None
    peak_time: datetime | None
    peak_category: str | None
    max_prob_severe: float
    hours_above_300: int
    risk_score: float  # 0–100
    risk_level: str  # "high" | "elevated" | "moderate"
    complaints: HotspotComplaints  # within radius_m, last complaint_days days
    actions: list[str]


class HotspotsOut(BaseModel):
    mode: str
    issued_at: datetime | None
    reference_time: datetime
    radius_m: int
    complaint_days: int
    hotspots: list[Hotspot]


@router.get("/grap", response_model=GrapOut)
def get_grap(db: DbSession, _admin: AdminUser) -> dict:
    """City-wide GRAP stage now and over the next 72 h, with probabilities and drivers."""
    return grap(db)


@router.get("/hotspots", response_model=HotspotsOut)
def get_hotspots(db: DbSession, _admin: AdminUser) -> dict:
    """Stations ranked by forecast risk + nearby complaints, with suggested actions."""
    return hotspots(db)
