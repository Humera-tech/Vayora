"""Pydantic v2 schemas for stations."""
from datetime import datetime

from pydantic import BaseModel


class StationOut(BaseModel):
    id: int
    code: str
    name: str
    lat: float
    lon: float
    agency: str
    # Latest observation; null when the station has no readings yet.
    latest_aqi: int | None
    latest_ts: datetime | None
    category: str | None
    color: str | None
