"""Pydantic v2 schemas for forecast alerts (see app/services/alert_engine.py)."""
from datetime import datetime
from typing import Literal

from pydantic import BaseModel


class AlertStation(BaseModel):
    id: int
    code: str
    name: str


class AlertOut(BaseModel):
    id: str
    station: AlertStation
    category: Literal["Severe", "Very Poor"]  # "Very Poor" = Very Poor or worse
    start: datetime
    end: datetime  # exclusive
    max_probability: float
    peak_p50: float
    peak_time: datetime
    issued_at: datetime
    mode: Literal["live", "replay"]


class AlertsResponse(BaseModel):
    issued_at: datetime | None
    mode: Literal["live", "replay"]
    alerts: list[AlertOut]
