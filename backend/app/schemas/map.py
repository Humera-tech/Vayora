"""Pydantic v2 schemas for the AQI map (see app/services/map_service.py)."""
from datetime import datetime

from pydantic import BaseModel


class SurfaceCell(BaseModel):
    lat: float
    lon: float
    aqi: float
    confidence: float  # 1 within 5 km of a station, fading to 0 at 12 km


class SurfaceGrid(BaseModel):
    lat_min: float
    lat_max: float
    lon_min: float
    lon_max: float
    rows: int
    cols: int
    cell_km: float


class MapStation(BaseModel):
    id: int
    code: str
    name: str
    lat: float
    lon: float
    aqi: int | None
    category: str | None
    color: str | None
    p_severe_at: float | None  # at the selected hour (null for "now")
    p_severe_max_72h: float | None
    issued_at: datetime | None
    data_status: str | None = None


class MapSurface(BaseModel):
    offset_h: int
    valid_at: datetime | None
    grid: SurfaceGrid
    cells: list[SurfaceCell]  # row-major: north→south, then west→east
    stations: list[MapStation]
