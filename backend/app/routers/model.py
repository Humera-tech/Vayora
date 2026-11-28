"""Router: GET /model/metrics — headline accuracy of the forecast model.

Reads backend/ml/artifacts/metrics.json (written by ml.training.train) and, if present,
calibration.json (ml.training.calibrate). Missing or unreadable files give
{"available": false} instead of an error.
"""
import json
from datetime import datetime
from pathlib import Path

from fastapi import APIRouter
from pydantic import BaseModel

from app.core.config import BACKEND_DIR
from app.core.deps import CurrentUser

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


class ModelMetricsOut(BaseModel):
    available: bool
    trained_at: datetime | None = None
    test: SplitMetrics | None = None
    holdout: SplitMetrics | None = None
    calibration_k: float | None = None
    calibrated_test_coverage: float | None = None  # P10–P90 coverage on test after calibration


def _read(path: Path) -> dict | None:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None


def _split(results: dict, name: str) -> SplitMetrics | None:
    core = (results.get(name) or {}).get("overall_core") or {}
    model = core.get("model")
    if not model:
        return None
    return SplitMetrics(
        rows=core.get("n"),
        severe_hours=core.get("n_severe"),
        mae=model.get("mae"),
        persistence_mae=(core.get("persistence") or {}).get("mae"),
        skill_vs_persistence=model.get("skill_vs_persistence"),
        severe_hit_rate=model.get("severe_hit_rate"),
        false_alarm_rate=model.get("false_alarm_rate"),
        category_accuracy=model.get("cat_acc"),
        coverage_p10_p90=model.get("coverage_p10_p90"),
    )


@router.get("/metrics", response_model=ModelMetricsOut)
def model_metrics(_user: CurrentUser) -> ModelMetricsOut:
    metrics = _read(ARTIFACTS / "metrics.json")
    if not metrics or not isinstance(metrics.get("results"), dict):
        return ModelMetricsOut(available=False)
    calibration = _read(ARTIFACTS / "calibration.json") or {}
    test_cal = ((calibration.get("report") or {}).get("test") or {}).get("coverage_after")
    test = _split(metrics["results"], "test")
    return ModelMetricsOut(
        available=test is not None,
        trained_at=metrics.get("trained_at"),
        test=test,
        holdout=_split(metrics["results"], "holdout"),
        calibration_k=calibration.get("k"),
        calibrated_test_coverage=test_cal,
    )
