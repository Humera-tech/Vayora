"""Pydantic v2 schemas for trusted contacts and SOS alerts."""
import re
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator

NOTE_MAX = 300
_PHONE = re.compile(r"^\+[1-9]\d{7,14}$")  # E.164
PHONE_HELP = "Enter the number with its country code, e.g. +91 98765 43210."


def normalize_phone(value: str) -> str:
    """'+91 98765-43210' -> '+919876543210'; raises ValueError if it isn't E.164."""
    v = re.sub(r"[\s\-().]", "", value.strip())
    if v.startswith("00"):
        v = "+" + v[2:]
    if not _PHONE.fullmatch(v):
        raise ValueError(PHONE_HELP)
    return v


def _clean(value: str | None) -> str | None:
    if value is None:
        return None
    value = " ".join(value.split())
    return value or None


def _name(value: str) -> str:
    value = " ".join(value.split())
    if not value:
        raise ValueError("Please enter a name.")
    if len(value) > 80:
        raise ValueError("The name must be 80 characters or fewer.")
    return value


def _relation(value: str | None) -> str | None:
    value = _clean(value)
    if value and len(value) > 40:
        raise ValueError("The relation must be 40 characters or fewer.")
    return value



class ContactCreate(BaseModel):
    name: str
    phone: str
    relation: str | None = None

    @field_validator("name")
    @classmethod
    def _v_name(cls, v: str) -> str:
        return _name(v)

    @field_validator("phone")
    @classmethod
    def _v_phone(cls, v: str) -> str:
        return normalize_phone(v)

    @field_validator("relation")
    @classmethod
    def _v_relation(cls, v: str | None) -> str | None:
        return _relation(v)



class ContactUpdate(BaseModel):
    """Only the fields sent are changed; send null to clear relation."""

    name: str | None = None
    phone: str | None = None
    relation: str | None = None

    @field_validator("name")
    @classmethod
    def _v_name(cls, v: str | None) -> str | None:
        return None if v is None else _name(v)

    @field_validator("phone")
    @classmethod
    def _v_phone(cls, v: str | None) -> str | None:
        return None if v is None else normalize_phone(v)

    @field_validator("relation")
    @classmethod
    def _v_relation(cls, v: str | None) -> str | None:
        return _relation(v)



class ContactOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    phone: str
    relation: str | None
    created_at: datetime


class SosRequest(BaseModel):
    lat: float | None = Field(default=None, ge=-90, le=90)
    lon: float | None = Field(default=None, ge=-180, le=180)
    accuracy_m: float | None = Field(default=None, ge=0, le=1_000_000)
    note: str | None = Field(default=None, max_length=NOTE_MAX)

    @field_validator("note")
    @classmethod
    def _v_note(cls, v: str | None) -> str | None:
        return _clean(v)


class ShareLink(BaseModel):
    name: str
    url: str


class StationRef(BaseModel):
    id: int
    name: str


class SosResponse(BaseModel):
    id: int
    message: str
    whatsapp_links: list[ShareLink]
    sms_links: list[ShareLink]
    location_included: bool
    nearest_station: StationRef | None
    aqi: int | None
    category: str | None
    created_at: datetime


class SosHistoryItem(BaseModel):
    id: int
    created_at: datetime
    lat: float | None
    lon: float | None
    accuracy_m: float | None
    nearest_station: StationRef | None
    aqi: int | None
    category: str | None
    message: str
    status: str
