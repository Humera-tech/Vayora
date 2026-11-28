"""Risk probabilities from P10/P50/P90 quantile forecasts.

Same assumption as the API's mock data: AQI ~ Normal(mean = P50, sigma from the
P10–P90 spread). prob_very_poor = P(AQI > 300); prob_severe = P(AQI > 400).
TODO (later): GRAP stage from the forecast.
"""
import numpy as np
from scipy.special import ndtr

Z90 = 1.2815515655446004  # standard-normal 90th percentile
VERY_POOR_THRESHOLD = 300.0
SEVERE_THRESHOLD = 400.0


def prob_above(threshold: float, p10: np.ndarray, p50: np.ndarray, p90: np.ndarray) -> np.ndarray:
    """P(AQI > threshold) per row, vectorised."""
    sigma = np.maximum((np.asarray(p90) - np.asarray(p10)) / (2 * Z90), 1e-6)
    return 1.0 - ndtr((threshold - np.asarray(p50)) / sigma)


def prob_very_poor(p10: np.ndarray, p50: np.ndarray, p90: np.ndarray) -> np.ndarray:
    return prob_above(VERY_POOR_THRESHOLD, p10, p50, p90)


def prob_severe(p10: np.ndarray, p50: np.ndarray, p90: np.ndarray) -> np.ndarray:
    return prob_above(SEVERE_THRESHOLD, p10, p50, p90)
