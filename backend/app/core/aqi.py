"""CPCB AQI categories: the single backend source for category names, bands and colours.

Bands (National AQI, CPCB):
    0–50 Good, 51–100 Satisfactory, 101–200 Moderate,
    201–300 Poor, 301–400 Very Poor, 401–500 Severe.

The colours match frontend/src/utils/aqiColors.ts.
"""
from dataclasses import dataclass


@dataclass(frozen=True)
class AqiBand:
    category: str
    min: int
    max: int
    color: str


AQI_BANDS: tuple[AqiBand, ...] = (
    AqiBand("Good", 0, 50, "#00B050"),
    AqiBand("Satisfactory", 51, 100, "#92D050"),
    AqiBand("Moderate", 101, 200, "#FFD700"),
    AqiBand("Poor", 201, 300, "#FF9900"),
    AqiBand("Very Poor", 301, 400, "#FF0000"),
    AqiBand("Severe", 401, 500, "#7E0023"),
)

CATEGORY_ORDER: tuple[str, ...] = tuple(b.category for b in AQI_BANDS)

AQI_MIN = 0
AQI_MAX = 500
# Upper edges of the Poor and Very Poor bands. "Very Poor or worse" means AQI > 300,
# "Severe" means AQI > 400. Forecast probabilities use these same thresholds.
VERY_POOR_THRESHOLD = 300
SEVERE_THRESHOLD = 400


def clip_aqi(value: float) -> float:
    return max(float(AQI_MIN), min(float(AQI_MAX), value))


def aqi_band(aqi: float) -> AqiBand:
    value = round(clip_aqi(aqi))
    for band in AQI_BANDS:
        if value <= band.max:
            return band
    return AQI_BANDS[-1]


def aqi_category(aqi: float) -> str:
    return aqi_band(aqi).category


def aqi_color(aqi: float) -> str:
    return aqi_band(aqi).color


def category_rank(category: str) -> int:
    """0 for Good up to 5 for Severe."""
    return CATEGORY_ORDER.index(category)
