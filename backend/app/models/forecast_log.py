"""SQLAlchemy model: ForecastLog — every LIVE forecast ever issued, kept for verification.

The `forecasts` table holds only the latest issue per station (what the app shows);
forecast_log is append-only (ml.inference.predict_live / backfill_live) and gets
actual_aqi filled in once the target hour has a reading (ml.inference.forecast_log).
aqi_at_issue is the AQI known at issued_at, for the persistence baseline (readings
older than 7 days are not kept, so it is stored here).
"""
from datetime import datetime

from sqlalchemy import DateTime, Float, ForeignKey, Index, Integer, SmallInteger, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class ForecastLog(Base):
    __tablename__ = "forecast_log"
    __table_args__ = (
        UniqueConstraint("station_id", "issued_at", "target_ts", name="uq_forecast_log_station_issue_target"),
        Index("ix_forecast_log_target_ts", "target_ts"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    station_id: Mapped[int] = mapped_column(Integer, ForeignKey("stations.id", ondelete="CASCADE"), nullable=False)
    issued_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    target_ts: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    horizon_h: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    p10: Mapped[float] = mapped_column(Float, nullable=False)
    p50: Mapped[float] = mapped_column(Float, nullable=False)
    p90: Mapped[float] = mapped_column(Float, nullable=False)
    prob_very_poor: Mapped[float] = mapped_column(Float, nullable=False)
    prob_severe: Mapped[float] = mapped_column(Float, nullable=False)
    aqi_at_issue: Mapped[float | None] = mapped_column(Float, nullable=True)
    actual_aqi: Mapped[int | None] = mapped_column(Integer, nullable=True)
    verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
