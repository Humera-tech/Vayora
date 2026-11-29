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
    # Live pipeline status: "live" | "stale" | "no_data"; null = not live data (seed/replay).
    data_status: str | None = None


class SparkPoint(BaseModel):
    ts: datetime
    aqi: float


class StationOverview(BaseModel):
    """One dashboard tile: the station, its last 24 h of readings and next 24 h of P50."""

    station: StationOut
    issued_at: datetime | None
    mode: str  # "live" | "replay"
    history: list[SparkPoint]
    forecast: list[SparkPoint]
