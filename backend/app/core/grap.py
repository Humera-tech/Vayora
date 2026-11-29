"""GRAP (Graded Response Action Plan, CAQM) stages for Delhi-NCR: the ONE place for thresholds.

A stage applies when the city-wide AQI is ABOVE its threshold:
    Stage I   AQI 201–300  (Poor)
    Stage II  AQI 301–400  (Very Poor)
    Stage III AQI 401–450  (Severe)
    Stage IV  AQI > 450    (Severe+)
Measures are short, generic summaries for the console checklist. Thresholds/measures
follow CAQM's GRAP; verify the current official schedule before acting.
"""

GRAP_STAGES: tuple[tuple[str, int], ...] = (
    ("I", 200),
    ("II", 300),
    ("III", 400),
    ("IV", 450),
)

GRAP_MEASURES: dict[str, list[str]] = {
    "I": [
        "Enforce dust control at construction and demolition sites",
        "Mechanised road sweeping and water sprinkling on major roads",
        "Strict action against open burning of waste and biomass",
        "Check visibly polluting vehicles (PUC enforcement)",
    ],
    "II": [
        "Raise parking fees to discourage private vehicles",
        "Increase metro and bus frequency",
        "Stop diesel generator use except for essential services",
        "Daily sprinkling with dust suppressants on hotspot roads",
    ],
    "III": [
        "Restrict non-essential construction and demolition",
        "Restrict older BS-III petrol / BS-IV diesel four-wheelers",
        "Close stone crushers and mining activity",
        "Consider hybrid / online classes for younger students",
    ],
    "IV": [
        "Stop entry of non-essential trucks into Delhi",
        "Halt construction, including linear public projects",
        "School advisories: move classes online where possible",
        "Advise work from home for public and private offices",
    ],
}


def grap_stage(aqi: float | None) -> str | None:
    """The highest stage whose threshold the AQI exceeds, or None (below Stage I)."""
    if aqi is None:
        return None
    stage = None
    for name, above in GRAP_STAGES:
        if aqi > above:
            stage = name
    return stage


def stage_rank(stage: str | None) -> int:
    """0 = below Stage I, 1..4 = Stage I..IV."""
    return 0 if stage is None else [s for s, _ in GRAP_STAGES].index(stage) + 1
