"""Pydantic v2 schemas for forecasts and reading history.

The mock data and the future ML model both produce this exact shape.
"""
from datetime import datetime
from typing import Literal

from pydantic import BaseModel

from app.schemas.station import StationOut


class ForecastPoint(BaseModel):
    target_ts: datetime
    p10: float
    p50: float
    p90: float
    category: str  # category of p50
    prob_very_poor: float  # P(AQI > 300)
    prob_severe: float  # P(AQI > 400)


class RiskWindow(BaseModel):
    start: datetime  # first hour in the window
    end: datetime  # exclusive: one hour after the last hour in the window
    category: str  # "Severe" or "Very Poor" (meaning Very Poor or worse)
    probability: float  # highest hourly probability inside the window


class ForecastSummary(BaseModel):
    current_aqi: int | None
    peak_aqi: float | None
    peak_time: datetime | None
    worst_category: str | None
    risk_window: RiskWindow | None


class ReadingOut(BaseModel):
    ts: datetime
    aqi: int
    pm25: float | None
    pm10: float | None
    category: str


class ForecastResponse(BaseModel):
    station: StationOut
    issued_at: datetime | None  # null when the station has no forecast yet
    # "replay": a past forecast shown against what actually happened.
    mode: Literal["live", "replay"]
    points: list[ForecastPoint]
    summary: ForecastSummary
    # Observed readings in (issued_at, issued_at + 72 h]. Usually empty in live mode.
    actuals: list[ReadingOut]
