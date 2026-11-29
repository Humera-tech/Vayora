"""Router: GET /model/metrics — accuracy of the forecast model (headline, per horizon, per station).
GET /model/live-metrics and /model/live-series — live performance from forecast_log.

Reads backend/ml/artifacts/metrics.json (written by ml.training.train) and, if present,
calibration.json (ml.training.calibrate) and feature_list.json (station flags). Missing or unreadable files give
{"available": false} instead of an error.
"""
import json
from datetime import datetime
from pathlib import Path

from typing import Annotated

from fastapi import APIRouter, Query
from pydantic import BaseModel

from app.core.config import BACKEND_DIR
from app.core.deps import CurrentUser, DbSession
from app.services.live_metrics_service import live_metrics, live_series

router = APIRouter(prefix="/model", tags=["model"])

ARTIFACTS = BACKEND_DIR / "ml" / "artifacts"


class SplitMetrics(BaseModel):
    rows: int | None
    severe_hours: int | None
    mae: float | None
    persistence_mae: float | None
    skill_vs_persistence: float | None  # % MAE improvement over persistence
    severe_hit_rate: float | None
    false_alarm_rate: float | None
    category_accuracy: float | None
    coverage_p10_p90: float | None  # before calibration


class HorizonMetrics(SplitMetrics):
    block: str  # "1-24h" | "25-48h" | "49-72h"


class StationMetrics(SplitMetrics):
    code: str
    name: str
    low_confidence: bool


class StationRef(BaseModel):
    code: str
    name: str


class ModelMetricsOut(BaseModel):
    available: bool
    trained_at: datetime | None = None
    test: SplitMetrics | None = None
    holdout: SplitMetrics | None = None
    calibration_k: float | None = None
    calibrated_test_coverage: float | None = None  # P10–P90 coverage on test after calibration
    test_by_horizon: list[HorizonMetrics] = []  # core stations
    test_by_station: list[StationMetrics] = []
    train_only_stations: list[StationRef] = []  # trained on, never tested (no 2024–25 data)


def _read(path: Path) -> dict | None:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None


def _fields(block: dict) -> dict | None:
    model = (block or {}).get("model")
    if not model:
        return None
    return {
        "rows": block.get("n"),
        "severe_hours": block.get("n_severe"),
        "mae": model.get("mae"),
        "persistence_mae": (block.get("persistence") or {}).get("mae"),
        "skill_vs_persistence": model.get("skill_vs_persistence"),
        "severe_hit_rate": model.get("severe_hit_rate"),
        "false_alarm_rate": model.get("false_alarm_rate"),
        "category_accuracy": model.get("cat_acc"),
        "coverage_p10_p90": model.get("coverage_p10_p90"),
    }


def _split(results: dict, name: str) -> SplitMetrics | None:
    f = _fields((results.get(name) or {}).get("overall_core") or {})
    return SplitMetrics(**f) if f else None


@router.get("/metrics", response_model=ModelMetricsOut)
def model_metrics(_user: CurrentUser) -> ModelMetricsOut:
    metrics = _read(ARTIFACTS / "metrics.json")
    if not metrics or not isinstance(metrics.get("results"), dict):
        return ModelMetricsOut(available=False)
    calibration = _read(ARTIFACTS / "calibration.json") or {}
    features = _read(ARTIFACTS / "feature_list.json") or {}
    test_cal = ((calibration.get("report") or {}).get("test") or {}).get("coverage_after")
    results = metrics["results"]
    test_block = results.get("test") or {}
    names: dict = metrics.get("station_names") or {}
    low_conf = set(features.get("low_confidence_stations") or [])

    by_horizon = [
        HorizonMetrics(block=label, **f)
        for label, block in (test_block.get("by_horizon_core") or {}).items()
        if (f := _fields(block))
    ]
    by_station = [
        StationMetrics(code=code, name=names.get(code, code), low_confidence=code in low_conf, **f)
        for code, block in (test_block.get("by_station") or {}).items()
        if (f := _fields(block))
    ]
    test = _split(results, "test")
    return ModelMetricsOut(
        available=test is not None,
        trained_at=metrics.get("trained_at"),
        test=test,
        holdout=_split(results, "holdout"),
        calibration_k=calibration.get("k"),
        calibrated_test_coverage=test_cal,
        test_by_horizon=by_horizon,
        test_by_station=sorted(by_station, key=lambda m: (m.low_confidence, m.name)),
        train_only_stations=[StationRef(code=c, name=names.get(c, c)) for c in features.get("train_only_stations") or []],
    )


def headline_metrics() -> tuple[SplitMetrics | None, float | None]:
    """(core test metrics, calibrated test coverage) — shared with the public summary."""
    metrics = _read(ARTIFACTS / "metrics.json")
    if not metrics or not isinstance(metrics.get("results"), dict):
        return None, None
    calibration = _read(ARTIFACTS / "calibration.json") or {}
    coverage = ((calibration.get("report") or {}).get("test") or {}).get("coverage_after")
    return _split(metrics["results"], "test"), coverage


# --- Live performance (forecast_log) ----------------------------------------------------

class LiveMetricBlock(BaseModel):
    verified: int
    mae: float | None
    persistence_mae: float | None  # AQI at issue time, same rows
    skill_pct: float | None
    coverage: float | None  # share of actuals inside P10–P90
    severe_hits: int
    severe_misses: int
    false_alarms: int
    severe_hit_rate: float | None
    false_alarm_rate: float | None  # false alarms / Severe warnings


class LiveHorizonBlock(LiveMetricBlock):
    block: str  # "1-24h" | "25-48h" | "49-72h"


class LiveStationBlock(LiveMetricBlock):
    station_id: int
    name: str


class LiveMetricsOut(BaseModel):
    days: int
    logged: int  # all rows in forecast_log
    latest_issue: datetime | None
    window_start: datetime | None
    window_end: datetime | None  # latest verified target hour
    issues: int  # distinct issue times in the window
    overall: LiveMetricBlock
    by_horizon: list[LiveHorizonBlock]
    by_station: list[LiveStationBlock]


class LiveSeriesPoint(BaseModel):
    issued_at: datetime
    target_ts: datetime
    p10: float
    p50: float
    p90: float
    actual: int | None


class LiveSeriesOut(BaseModel):
    lead_h: int
    window_start: datetime | None
    window_end: datetime | None
    points: list[LiveSeriesPoint]
    verified: int
    mae: float | None


@router.get("/live-metrics", response_model=LiveMetricsOut)
def get_live_metrics(db: DbSession, _user: CurrentUser, days: Annotated[int, Query(ge=1, le=30)] = 7) -> dict:
    """Accuracy of the live forecasts (forecast_log) over the last `days` of verified hours."""
    return live_metrics(db, days)


@router.get("/live-series", response_model=LiveSeriesOut)
def get_live_series(
    db: DbSession,
    _user: CurrentUser,
    station_id: Annotated[int, Query()],
    lead_h: Annotated[int, Query(ge=1, le=72)] = 24,
) -> dict:
    """For the last 7 days: the forecast issued lead_h hours earlier vs the actual, per hour."""
    return live_series(db, station_id, lead_h)
