"""Forecast metrics.

For a set of rows with `target` and point forecasts:
- mae, rmse
- cat_acc: share of rows where the forecast's CPCB category equals the actual one
- severe_hit_rate: of rows with actual > 400, the share that were warned
  (model: P(Severe) >= 0.5; baselines: forecast > 400). None if there were no Severe hours.
- false_alarm_rate: of warned rows, the share where actual <= 400 (false-alarm ratio).
  None if nothing was warned.
- coverage_p10_p90: share of rows with P10 <= actual <= P90 (model only; target ~0.80)
- skill_vs_persistence: % MAE improvement over persistence on the same rows.
"""
import numpy as np
import pandas as pd

CATEGORY_EDGES = (50, 100, 200, 300, 400)  # CPCB band upper edges; > 400 is Severe
SEVERE = 400.0
SEVERE_PROB = 0.5
HORIZON_BLOCKS = (("1-24h", 1, 24), ("25-48h", 25, 48), ("49-72h", 49, 72))


def category_index(aqi: np.ndarray) -> np.ndarray:
    """0 = Good ... 5 = Severe (values rounded first, as on the CPCB scale)."""
    return np.digitize(np.round(np.asarray(aqi, dtype=float)), CATEGORY_EDGES, right=True)


def _rate(num: int, den: int) -> float | None:
    return None if den == 0 else round(num / den, 4)


def point_metrics(actual: np.ndarray, pred: np.ndarray, warned: np.ndarray) -> dict:
    err = pred - actual
    severe = actual > SEVERE
    return {
        "mae": round(float(np.mean(np.abs(err))), 2),
        "rmse": round(float(np.sqrt(np.mean(err**2))), 2),
        "cat_acc": round(float(np.mean(category_index(pred) == category_index(actual))), 4),
        "severe_hit_rate": _rate(int((severe & warned).sum()), int(severe.sum())),
        "false_alarm_rate": _rate(int((warned & ~severe).sum()), int(warned.sum())),
    }


def evaluate(df: pd.DataFrame, baseline_cols: tuple[str, ...]) -> dict:
    """Metrics for the model (p10/p50/p90/p_severe columns) and each baseline column."""
    actual = df["target"].to_numpy(dtype=float)
    out: dict = {"n": int(len(df)), "n_severe": int((actual > SEVERE).sum())}
    if len(df) == 0:
        return out

    model = point_metrics(actual, df["p50"].to_numpy(), df["p_severe"].to_numpy() >= SEVERE_PROB)
    model["coverage_p10_p90"] = round(
        float(np.mean((df["p10"].to_numpy() <= actual) & (actual <= df["p90"].to_numpy()))), 4
    )
    out["model"] = model

    for col in baseline_cols:
        pred = df[col].to_numpy(dtype=float)
        ok = ~np.isnan(pred)
        m = point_metrics(actual[ok], pred[ok], pred[ok] > SEVERE) if ok.any() else {}
        m["n"] = int(ok.sum())
        out[col] = m

    pers = out.get("persistence", {}).get("mae")
    if pers:
        out["model"]["skill_vs_persistence"] = round(100 * (1 - model["mae"] / pers), 1)
    return out


def by_horizon_block(df: pd.DataFrame, baseline_cols: tuple[str, ...]) -> dict:
    return {
        name: evaluate(df[(df["horizon"] >= lo) & (df["horizon"] <= hi)], baseline_cols)
        for name, lo, hi in HORIZON_BLOCKS
    }


def by_station(df: pd.DataFrame, baseline_cols: tuple[str, ...]) -> dict:
    return {
        str(code): evaluate(part, baseline_cols)
        for code, part in df.groupby("station_code", observed=True, sort=False)
    }
