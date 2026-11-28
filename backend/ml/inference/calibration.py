"""P10–P90 band calibration: one scale factor k, fitted by ml.training.calibrate.

    P10' = P50 - k * (P50 - P10),   P90' = P50 + k * (P90 - P50)

P50 is unchanged, so MAE is unaffected. Results are clipped to 0–500 and re-sorted.
"""
import json

import numpy as np

from ml.stations import ML_DIR

CALIBRATION_PATH = ML_DIR / "artifacts" / "calibration.json"


def widen(q: np.ndarray, k: float) -> np.ndarray:
    """Apply the band scale to an (n, 3) array of P10/P50/P90."""
    p10, p50, p90 = q[:, 0], q[:, 1], q[:, 2]
    out = np.column_stack([p50 - k * (p50 - p10), p50, p50 + k * (p90 - p50)])
    return np.sort(np.clip(out, 0, 500), axis=1)


def load_scale() -> float:
    """The fitted k, or 1.0 (no change) if calibrate hasn't been run."""
    try:
        return float(json.loads(CALIBRATION_PATH.read_text(encoding="utf-8"))["k"])
    except (OSError, KeyError, ValueError):
        print(f"  (no calibration at {CALIBRATION_PATH}; using k = 1.0)")
        return 1.0
