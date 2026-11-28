"""The 10 Vayora stations as the ML pipeline sees them.

Codes, names and coordinates MUST match backend/scripts/seed_mock_data.py (STATIONS);
this copy exists so the ML code doesn't import app settings (which need a .env).

Raw file names are mapped explicitly rather than guessed:
- hist_file:   ml/data/raw/aqi/        (2017–2023, wide hourly AQI)
- recent_file: ml/data/raw/aqi_2024_25/ (2024–2025, 15-min concentrations) or None
"""
from dataclasses import dataclass
from pathlib import Path

ML_DIR = Path(__file__).resolve().parent
RAW_DIR = ML_DIR / "data" / "raw"
PROCESSED_DIR = ML_DIR / "data" / "processed"
HIST_DIR = RAW_DIR / "aqi"
RECENT_DIR = RAW_DIR / "aqi_2024_25"
WEATHER_RAW_DIR = RAW_DIR / "weather"


@dataclass(frozen=True)
class MlStation:
    code: str
    name: str
    lat: float
    lon: float
    agency: str
    hist_file: str
    recent_file: str | None
    low_confidence: bool = False  # poor coverage / noisy sensors: report separately
    train_only: bool = False  # no 2024–25 data: can't be validated, tested or run live


STATIONS: tuple[MlStation, ...] = (
    MlStation("anand_vihar", "Anand Vihar", 28.6469, 77.3164, "DPCC",
              "anand_vihar.csv", "del-anand-vihar-dpcc-2024-25.csv"),
    # The raw file really is named "ito..csv"; it is read as-is.
    MlStation("ito", "ITO", 28.6286, 77.2410, "CPCB",
              "ito..csv", "del-ito-cpcb-2024-25.csv"),
    MlStation("punjabi_bagh", "Punjabi Bagh", 28.6740, 77.1310, "DPCC",
              "punjabi_bagh.csv", None, train_only=True),
    MlStation("rk_puram", "R.K. Puram", 28.5633, 77.1869, "DPCC",
              "rk_puram.csv", "del-r-k-puram-dpcc-2024-25.csv"),
    MlStation("dwarka_sec8", "Dwarka Sec-8", 28.5710, 77.0719, "DPCC",
              "dwarka_sec8.csv", "del-dwarka-sector-8-dpcc-2024-25.csv"),
    MlStation("rohini", "Rohini", 28.7325, 77.1199, "DPCC",
              "rohini.csv", "del-rohini-dpcc-2024-25.csv"),
    MlStation("lodhi_road", "Lodhi Road", 28.5918, 77.2273, "IITM",
              "lodhi_road.csv", "del-lodhi-road-iitm-2024-25.csv", low_confidence=True),
    MlStation("mandir_marg", "Mandir Marg", 28.6364, 77.2011, "DPCC",
              "mandir_marg.csv", "del-mandir-marg-dpcc-2024-25.csv"),
    MlStation("jahangirpuri", "Jahangirpuri", 28.7328, 77.1706, "DPCC",
              "jahangirpuri.csv", "del-jahangirpuri-dpcc-2024-25.csv"),
    MlStation("okhla_phase2", "Okhla Phase-2", 28.5308, 77.2713, "DPCC",
              "okhla_phase2.csv", "del-okhla-phase-2-dpcc-2024-25.csv"),
)

STATION_BY_CODE = {s.code: s for s in STATIONS}
