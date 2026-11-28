"""Reference forecasts the model has to beat. Both use only what is known at issue time t.

- persistence:          AQI(t + h) = AQI(t)
- same hour yesterday:  AQI(t + h) = the latest observed AQI at the target's hour of day,
                        i.e. AQI(t + h - 24 * ceil(h / 24)). For h <= 24 that is yesterday.
"""
import pandas as pd

BASELINES = ("persistence", "same_hour_yesterday")


def persistence(df: pd.DataFrame) -> pd.Series:
    return df["aqi_now"]


def same_hour_yesterday(df: pd.DataFrame) -> pd.Series:
    return df["aqi_same_hour_prev"]


def predict_baselines(df: pd.DataFrame) -> dict[str, pd.Series]:
    return {"persistence": persistence(df), "same_hour_yesterday": same_hour_yesterday(df)}
