"""SQLAlchemy model: Station (an air-quality monitoring station)."""
from sqlalchemy import CheckConstraint, Float, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base

AGENCIES = ("CPCB", "DPCC", "IITM")
DATA_STATUSES = ("live", "stale", "no_data")
# Stations whose data shouldn't feed the map surface or alerts.
INACTIVE_STATUSES = ("stale", "no_data")


class Station(Base):
    __tablename__ = "stations"
    __table_args__ = (
        UniqueConstraint("code", name="uq_stations_code"),
        CheckConstraint("agency IN ('CPCB', 'DPCC', 'IITM')", name="ck_stations_agency"),
        CheckConstraint(
            "data_status IS NULL OR data_status IN ('live', 'stale', 'no_data')", name="ck_stations_data_status"
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    # Stable slug used by ingestion and seeding, e.g. "anand_vihar".
    code: Mapped[str] = mapped_column(String(64), nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    lat: Mapped[float] = mapped_column(Float, nullable=False)
    lon: Mapped[float] = mapped_column(Float, nullable=False)
    agency: Mapped[str] = mapped_column(String(10), nullable=False)
    # Set by the live pipeline (ml.inference.predict_live): "live" | "stale" | "no_data".
    # NULL = not live data (mock seed or replay demo).
    data_status: Mapped[str | None] = mapped_column(String(10), nullable=True)
