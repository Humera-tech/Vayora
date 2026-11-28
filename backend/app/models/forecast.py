"""SQLAlchemy model: Forecast (one hourly quantile forecast for a station).

A forecast run ("issue") writes one row per target hour, all sharing issued_at.
prob_very_poor = P(AQI > 300), i.e. Very Poor or worse; prob_severe = P(AQI > 400).
"""
from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, Float, ForeignKey, Index, Integer
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class Forecast(Base):
    __tablename__ = "forecasts"
    __table_args__ = (
        Index("ix_forecasts_station_issued", "station_id", "issued_at"),
        CheckConstraint("p10 <= p50 AND p50 <= p90", name="ck_forecasts_quantile_order"),
        CheckConstraint("prob_very_poor BETWEEN 0 AND 1", name="ck_forecasts_prob_very_poor"),
        CheckConstraint("prob_severe BETWEEN 0 AND 1", name="ck_forecasts_prob_severe"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    station_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("stations.id", ondelete="CASCADE"), nullable=False
    )
    issued_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    target_ts: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    p10: Mapped[float] = mapped_column(Float, nullable=False)
    p50: Mapped[float] = mapped_column(Float, nullable=False)
    p90: Mapped[float] = mapped_column(Float, nullable=False)
    prob_very_poor: Mapped[float] = mapped_column(Float, nullable=False)
    prob_severe: Mapped[float] = mapped_column(Float, nullable=False)
