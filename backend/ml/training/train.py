"""Train LightGBM quantile models (P10/P50/P90) for 1–72 h AQI and evaluate them.

Run from backend/:  python -m ml.training.train  [--max-rounds 3000] [--learning-rate 0.05]

Split (a row belongs to a split only if BOTH its issue time and target time fall in it,
so no forecast straddles a boundary):
- train:      2017-01 → 2023-09, plus 2024-03 → 2024-09
- validation: 2023-10 → 2024-02   (early stopping)
- test:       2024-10 → 2025-02
- holdout:    2025-10 → 2025-12
Train-only stations (Punjabi Bagh) are used for training only. Low-confidence stations
(Lodhi Road) are trained on, kept out of early stopping, and reported separately: the
"core" metrics exclude them.

Outputs in ml/artifacts/: lgbm_p10.joblib, lgbm_p50.joblib, lgbm_p90.joblib,
feature_list.json, metrics.json.
"""
import argparse
import json
from datetime import datetime, timezone

import joblib
import lightgbm as lgb
import numpy as np
import pandas as pd

from ml.evaluation.evaluate import by_horizon_block, by_station, evaluate
from ml.features.build_features import CATEGORICAL, FEATURES, HORIZONS, OUTPUT as FEATURES_PATH, STATION_CODES
from ml.inference.risk import prob_severe, prob_very_poor
from ml.stations import ML_DIR, STATION_BY_CODE, STATIONS
from ml.training.baselines import BASELINES, predict_baselines

ARTIFACTS = ML_DIR / "artifacts"
QUANTILES = {"p10": 0.1, "p50": 0.5, "p90": 0.9}

SPLITS: dict[str, list[tuple[str, str]]] = {
    "train": [("2017-01-01", "2023-10-01"), ("2024-03-01", "2024-10-01")],
    "validation": [("2023-10-01", "2024-03-01")],
    "test": [("2024-10-01", "2025-03-01")],
    "holdout": [("2025-10-01", "2026-01-01")],
}  # [start, end) in IST

TRAIN_ONLY = {s.code for s in STATIONS if s.train_only}
LOW_CONFIDENCE = {s.code for s in STATIONS if s.low_confidence}

BASE_PARAMS = dict(
    objective="quantile",
    num_leaves=63,
    min_child_samples=200,
    subsample=0.8,
    subsample_freq=1,
    colsample_bytree=0.8,
    reg_lambda=1.0,
    n_jobs=-1,
    verbose=-1,
)


# --- Data ---------------------------------------------------------------------

def _in_ranges(ts: pd.Series, ranges: list[tuple[str, str]]) -> np.ndarray:
    mask = np.zeros(len(ts), dtype=bool)
    for start, end in ranges:
        mask |= ((ts >= pd.Timestamp(start)) & (ts < pd.Timestamp(end))).to_numpy()
    return mask


def load_splits() -> dict[str, pd.DataFrame]:
    df = pd.read_parquet(FEATURES_PATH)
    df["station_code"] = pd.Categorical(df["station_code"].astype(str), categories=STATION_CODES)
    out = {}
    for name, ranges in SPLITS.items():
        part = df[_in_ranges(df["issue_ts"], ranges) & _in_ranges(df["target_ts"], ranges)]
        if name != "train":
            part = part[~part["station_code"].isin(TRAIN_ONLY)]
        if name == "validation":
            part = part[~part["station_code"].isin(LOW_CONFIDENCE)]
        out[name] = part.reset_index(drop=True)
    return out


# --- Model --------------------------------------------------------------------

def train_models(train: pd.DataFrame, val: pd.DataFrame, max_rounds: int, lr: float) -> dict[str, lgb.LGBMRegressor]:
    models = {}
    X, y = train[FEATURES], train["target"]
    Xv, yv = val[FEATURES], val["target"]
    for name, alpha in QUANTILES.items():
        print(f"\nTraining {name} (alpha={alpha}) on {len(X):,} rows ...")
        model = lgb.LGBMRegressor(**BASE_PARAMS, alpha=alpha, n_estimators=max_rounds, learning_rate=lr)
        model.fit(
            X, y,
            eval_set=[(Xv, yv)],
            eval_metric="quantile",
            categorical_feature=CATEGORICAL,
            callbacks=[lgb.early_stopping(100, verbose=False), lgb.log_evaluation(250)],
        )
        print(f"  best iteration {model.best_iteration_}")
        models[name] = model
    return models


def predict_quantiles(models: dict[str, lgb.LGBMRegressor], X: pd.DataFrame) -> np.ndarray:
    """(n, 3) array of P10/P50/P90, clipped to 0–500 and sorted so P10 <= P50 <= P90."""
    raw = np.column_stack([models[q].predict(X, num_iteration=models[q].best_iteration_) for q in QUANTILES])
    return np.sort(np.clip(raw, 0, 500), axis=1)


def add_predictions(df: pd.DataFrame, models: dict[str, lgb.LGBMRegressor]) -> pd.DataFrame:
    df = df.copy()
    q = predict_quantiles(models, df[FEATURES])
    df["p10"], df["p50"], df["p90"] = q[:, 0], q[:, 1], q[:, 2]
    df["p_very_poor"] = prob_very_poor(df["p10"], df["p50"], df["p90"])
    df["p_severe"] = prob_severe(df["p10"], df["p50"], df["p90"])
    for name, pred in predict_baselines(df).items():
        df[name] = pred.astype(float)
    return df


# --- Evaluation ---------------------------------------------------------------

def evaluate_split(df: pd.DataFrame) -> dict:
    core = df[~df["station_code"].isin(LOW_CONFIDENCE)]
    low = df[df["station_code"].isin(LOW_CONFIDENCE)]
    return {
        "overall_core": evaluate(core, BASELINES),
        "overall_all_stations": evaluate(df, BASELINES),
        "by_horizon_core": by_horizon_block(core, BASELINES),
        "by_station": by_station(df, BASELINES),
        "low_confidence": {
            str(code): {"overall": evaluate(part, BASELINES), "by_horizon": by_horizon_block(part, BASELINES)}
            for code, part in low.groupby("station_code", observed=True)
        },
    }


def feature_importance(model: lgb.LGBMRegressor, top: int = 15) -> list[dict]:
    gain = model.booster_.feature_importance(importance_type="gain")
    share = gain / gain.sum() * 100
    order = np.argsort(gain)[::-1][:top]
    names = model.booster_.feature_name()
    return [{"feature": names[i], "gain_pct": round(float(share[i]), 2)} for i in order]


# --- Printing -----------------------------------------------------------------

def _f(v, pct=False, width=7):
    if v is None:
        return f"{'—':>{width}}"
    return f"{v * 100:>{width - 1}.1f}%" if pct else f"{v:>{width}.1f}"


def _row(label: str, m: dict, n=None) -> str:
    return (f"  {label:<22}{_f(m.get('mae'))}{_f(m.get('rmse'))}{_f(m.get('cat_acc'), True)}"
            f"{_f(m.get('severe_hit_rate'), True, 9)}{_f(m.get('false_alarm_rate'), True, 8)}"
            f"{_f(m.get('coverage_p10_p90'), True, 8)}{_f(m.get('skill_vs_persistence'), width=8)}"
            f"{'' if n is None else f'{n:>10,}'}")


HEADER = f"  {'':<22}{'MAE':>7}{'RMSE':>7}{'CatAcc':>7}{'SevHit':>9}{'FalseAl':>8}{'Cov80':>8}{'Skill%':>8}{'n':>10}"


def print_split(name: str, res: dict) -> None:
    oc = res["overall_core"]
    if oc.get("n", 0) == 0:
        print(f"\n=== {name.upper()}: no rows ===")
        return
    print(f"\n=== {name.upper()}  core stations (excl. low confidence), {oc['n']:,} rows, {oc['n_severe']:,} Severe hours ===")
    print(HEADER)
    print(_row("LightGBM P50", oc["model"], oc["n"]))
    for b in BASELINES:
        print(_row(b.replace("_", " "), oc[b], oc[b].get("n")))
    print(_row("LightGBM, all stations", res["overall_all_stations"]["model"], res["overall_all_stations"]["n"]))

    print("\n  By horizon (core):")
    print(HEADER)
    for block, m in res["by_horizon_core"].items():
        if m.get("n"):
            print(_row(f"{block} model", m["model"], m["n"]))
            print(_row(f"{block} persistence", m["persistence"]))

    print("\n  By station (model P50):")
    print(HEADER)
    for code, m in res["by_station"].items():
        if m.get("n"):
            flag = "  [LOW CONFIDENCE]" if code in LOW_CONFIDENCE else ""
            print(_row(code, m["model"], m["n"]) + flag)


def print_summary(splits: dict[str, pd.DataFrame], results: dict, models: dict, importance: list[dict]) -> None:
    print("\nRows per split: " + ", ".join(f"{k} {len(v):,}" for k, v in splits.items()))
    print("Best iterations: " + ", ".join(f"{k} {m.best_iteration_}" for k, m in models.items()))
    print("Legend: SevHit = share of actual Severe hours warned (P(Severe) >= 0.5; baselines: forecast > 400);")
    print("        FalseAl = share of warnings that were not Severe; Cov80 = P10–P90 coverage (target 80%);")
    print("        Skill% = MAE improvement over persistence.")
    for name in ("test", "holdout"):
        print_split(name, results[name])
    for name in ("test", "holdout"):
        for code, m in results[name]["low_confidence"].items():
            o = m["overall"]
            if o.get("n"):
                print(f"\n  {name} {code} [LOW CONFIDENCE]:")
                print(HEADER)
                print(_row("LightGBM P50", o["model"], o["n"]))
                print(_row("persistence", o["persistence"]))
    print("\nTop 15 features (P50 model, % of total gain):")
    for i, f in enumerate(importance, 1):
        print(f"  {i:>2}. {f['feature']:<28} {f['gain_pct']:>6.2f}")


# --- Main ---------------------------------------------------------------------

def main() -> None:
    parser = argparse.ArgumentParser(description="Train LightGBM quantile AQI models.")
    parser.add_argument("--max-rounds", type=int, default=3000)
    parser.add_argument("--learning-rate", type=float, default=0.05)
    args = parser.parse_args()

    splits = load_splits()
    for k, v in splits.items():
        print(f"{k:<10} {len(v):>10,} rows")
    if splits["train"].empty or splits["validation"].empty:
        raise SystemExit("Train or validation split is empty: rebuild features first.")

    models = train_models(splits["train"], splits["validation"], args.max_rounds, args.learning_rate)

    results = {}
    for name in ("validation", "test", "holdout"):
        results[name] = evaluate_split(add_predictions(splits[name], models))
    importance = feature_importance(models["p50"])

    ARTIFACTS.mkdir(parents=True, exist_ok=True)
    for name, model in models.items():
        joblib.dump(model, ARTIFACTS / f"lgbm_{name}.joblib")
    trained_at = datetime.now(timezone.utc).isoformat(timespec="seconds")
    (ARTIFACTS / "feature_list.json").write_text(json.dumps({
        "features": FEATURES,
        "categorical": CATEGORICAL,
        "station_codes": STATION_CODES,
        "horizons": list(HORIZONS),
        "quantiles": QUANTILES,
        "low_confidence_stations": sorted(LOW_CONFIDENCE),
        "train_only_stations": sorted(TRAIN_ONLY),
        "trained_at": trained_at,
    }, indent=2), encoding="utf-8")
    (ARTIFACTS / "metrics.json").write_text(json.dumps({
        "trained_at": trained_at,
        "splits": {k: {"ranges": SPLITS[k], "rows": len(v)} for k, v in splits.items()},
        "best_iteration": {k: m.best_iteration_ for k, m in models.items()},
        "params": {**BASE_PARAMS, "learning_rate": args.learning_rate, "max_rounds": args.max_rounds},
        "results": results,
        "feature_importance_p50": importance,
        "station_names": {c: STATION_BY_CODE[c].name for c in STATION_CODES},
    }, indent=2), encoding="utf-8")

    print_summary(splits, results, models, importance)
    print(f"\nSaved models, feature_list.json and metrics.json to {ARTIFACTS}")


if __name__ == "__main__":
    main()
