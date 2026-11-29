"""SQLAlchemy models: TrustedContact (max 5 per user) and SosEvent (one SOS alert)."""
from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, Float, ForeignKey, Index, Integer, String, Text, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base

MAX_CONTACTS = 5
# "prepared": the message and WhatsApp/SMS links were made; the user sends it from their
# own phone. "sent" only appears on old events from an earlier automatic delivery.
SOS_STATUSES = ("prepared", "sent")


class TrustedContact(Base):
    __tablename__ = "trusted_contacts"
    __table_args__ = (
        UniqueConstraint("user_id", "phone", name="uq_trusted_contacts_user_phone"),
        Index("ix_trusted_contacts_user_id", "user_id"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    name: Mapped[str] = mapped_column(String(80), nullable=False)
    # E.164: "+" then 8–15 digits, e.g. "+919876543210".
    phone: Mapped[str] = mapped_column(String(16), nullable=False)
    relation: Mapped[str | None] = mapped_column(String(40), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())


class SosEvent(Base):
    __tablename__ = "sos_events"
    __table_args__ = (
        CheckConstraint("status IN ('prepared', 'sent')", name="ck_sos_events_status"),
        Index("ix_sos_events_user_created", "user_id", "created_at"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    lat: Mapped[float | None] = mapped_column(Float, nullable=True)
    lon: Mapped[float | None] = mapped_column(Float, nullable=True)
    accuracy_m: Mapped[float | None] = mapped_column(Float, nullable=True)
    nearest_station_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("stations.id", ondelete="SET NULL"), nullable=True
    )
    aqi_at_location: Mapped[int | None] = mapped_column(Integer, nullable=True)
    message: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(String(20), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())
