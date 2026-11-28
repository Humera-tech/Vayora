"""Router: admin endpoints, mounted under /api. Every route requires role = admin.

GET   /admin/complaints?status=&type=   newest first
GET   /admin/complaints/summary         counts by status
PATCH /admin/complaints/{id}            {status, admin_note?}

TODO (later phase): GET /admin/ward-risk.
"""
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import func, select

from app.core.deps import AdminUser, DbSession
from app.models.complaint import COMPLAINT_STATUSES, Complaint
from app.schemas.complaint import AdminComplaintOut, ComplaintStatus, ComplaintType, ComplaintUpdate
from app.services.complaint_service import to_admin_out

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
    counts = dict(db.execute(select(Complaint.status, func.count()).group_by(Complaint.status)).tuples())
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
