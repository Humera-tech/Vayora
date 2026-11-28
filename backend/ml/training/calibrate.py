"""Fit one scale factor k for the P10–P90 band so validation coverage is ~80%.

Run from backend/ (after ml.training.train):  python -m ml.training.calibrate

Coverage grows with k, so k is found by bisection on the validation split (core
stations, same rows as early stopping). Saves ml/artifacts/calibration.json and prints
coverage and Severe warning rates before/after on validation, test and holdout.
"""
import json
from datetime import datetime, timezone

import joblib
import numpy as np
import pandas as pd

from ml.evaluation.evaluate import SEVERE, SEVERE_PROB
from ml.features.build_features import FEATURES
from ml.inference.calibration import CALIBRATION_PATH, widen
from ml.inference.risk import prob_severe
from ml.training.train import ARTIFACTS, LOW_CONFIDENCE, QUANTILES, load_splits, predict_quantiles

TARGET_COVERAGE = 0.80
K_LOW, K_HIGH = 0.5, 4.0


def coverage(q: np.ndarray, y: np.ndarray) -> float:
    return float(np.mean((q[:, 0] <= y) & (y <= q[:, 2])))


def severe_rates(q: np.ndarray, y: np.ndarray) -> tuple[float | None, float | None]:
    warned = prob_severe(q[:, 0], q[:, 1], q[:, 2]) >= SEVERE_PROB
    severe = y > SEVERE
    hit = (severe & warned).sum() / severe.sum() if severe.any() else None
    fa = (warned & ~severe).sum() / warned.sum() if warned.any() else None
    return hit, fa


def fit_k(q: np.ndarray, y: np.ndarray) -> float:
    lo, hi = K_LOW, K_HIGH
    for _ in range(50):
        mid = (lo + hi) / 2
        if coverage(widen(q, mid), y) < TARGET_COVERAGE:
            lo = mid
        else:
            hi = mid
    return round(hi, 4)


def _fmt(v: float | None) -> str:
    return "  —  " if v is None else f"{v * 100:5.1f}%"


def main() -> None:
    models = {q: joblib.load(ARTIFACTS / f"lgbm_{q}.joblib") for q in QUANTILES}
    splits = load_splits()

    preds: dict[str, tuple[np.ndarray, np.ndarray]] = {}
    for name in ("validation", "test", "holdout"):
        part: pd.DataFrame = splits[name]
        part = part[~part["station_code"].isin(LOW_CONFIDENCE)]  # core stations
        if len(part):
            preds[name] = (predict_quantiles(models, part[FEATURES]), part["target"].to_numpy(dtype=float))

    q_val, y_val = preds["validation"]
    k = fit_k(q_val, y_val)

    report = {}
    print(f"Fitted k = {k} (target P10–P90 coverage {TARGET_COVERAGE:.0%} on validation, core stations)\n")
    print(f"  {'split':<11}{'coverage before':>16}{'after':>9}   {'Severe hit before':>18}{'after':>9}   {'false alarm before':>19}{'after':>9}")
    for name, (q, y) in preds.items():
        qc = widen(q, k)
        cb, ca = coverage(q, y), coverage(qc, y)
        (hb, fb), (ha, fa) = severe_rates(q, y), severe_rates(qc, y)
        report[name] = {
            "rows": int(len(y)),
            "coverage_before": round(cb, 4), "coverage_after": round(ca, 4),
            "severe_hit_before": hb and round(float(hb), 4), "severe_hit_after": ha and round(float(ha), 4),
            "false_alarm_before": fb and round(float(fb), 4), "false_alarm_after": fa and round(float(fa), 4),
        }
        print(f"  {name:<11}{_fmt(cb):>16}{_fmt(ca):>9}   {_fmt(hb):>18}{_fmt(ha):>9}   {_fmt(fb):>19}{_fmt(fa):>9}")

    CALIBRATION_PATH.write_text(json.dumps({
        "k": k,
        "method": "P10' = P50 - k*(P50-P10); P90' = P50 + k*(P90-P50); clipped 0-500",
        "target_coverage": TARGET_COVERAGE,
        "fitted_on": "validation (core stations)",
        "fitted_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "report": report,
    }, indent=2), encoding="utf-8")
    print(f"\nSaved {CALIBRATION_PATH}")


if __name__ == "__main__":
    main()
