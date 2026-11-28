"""Pydantic v2 schemas for complaints (citizen pollution reports)."""
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator

ComplaintType = Literal["garbage_burning", "construction_dust", "industrial_emission", "vehicle_smoke", "other"]
ComplaintStatus = Literal["received", "in_progress", "resolved", "rejected"]

DESCRIPTION_MAX = 500
ADDRESS_MAX = 200
NOTE_MAX = 500


class StationRef(BaseModel):
    id: int
    name: str


class ReporterRef(BaseModel):
    id: int
    full_name: str
    email: str


class ComplaintOut(BaseModel):
    id: int
    type: ComplaintType
    description: str
    lat: float
    lon: float
    address: str | None
    nearest_station: StationRef | None
    status: ComplaintStatus
    admin_note: str | None
    created_at: datetime
    updated_at: datetime
    # Relative to the API root; needs the Bearer token like every other endpoint.
    photo_url: str


class AdminComplaintOut(ComplaintOut):
    reporter: ReporterRef


class ComplaintUpdate(BaseModel):
    status: ComplaintStatus
    admin_note: str | None = Field(default=None, max_length=NOTE_MAX)

    @field_validator("admin_note")
    @classmethod
    def _note(cls, v: str | None) -> str | None:
        if v is None:
            return None
        v = v.strip()
        return v or None
