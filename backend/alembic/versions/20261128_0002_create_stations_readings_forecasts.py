"""create stations, readings, forecasts; FK users.home_station_id -> stations.id

Revision ID: 0002
Revises: 0001
Create Date: 2026-11-28
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0002"
down_revision: str | None = "0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "stations",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("code", sa.String(length=64), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("lat", sa.Float(), nullable=False),
        sa.Column("lon", sa.Float(), nullable=False),
        sa.Column("agency", sa.String(length=10), nullable=False),
        sa.UniqueConstraint("code", name="uq_stations_code"),
        sa.CheckConstraint("agency IN ('CPCB', 'DPCC', 'IITM')", name="ck_stations_agency"),
    )

    op.create_table(
        "readings",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "station_id",
            sa.Integer(),
            sa.ForeignKey("stations.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("ts", sa.DateTime(timezone=True), nullable=False),
        sa.Column("aqi", sa.Integer(), nullable=False),
        sa.Column("pm25", sa.Float(), nullable=True),
        sa.Column("pm10", sa.Float(), nullable=True),
        sa.UniqueConstraint("station_id", "ts", name="uq_readings_station_ts"),
    )

    op.create_table(
        "forecasts",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "station_id",
            sa.Integer(),
            sa.ForeignKey("stations.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("issued_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("target_ts", sa.DateTime(timezone=True), nullable=False),
        sa.Column("p10", sa.Float(), nullable=False),
        sa.Column("p50", sa.Float(), nullable=False),
        sa.Column("p90", sa.Float(), nullable=False),
        sa.Column("prob_very_poor", sa.Float(), nullable=False),
        sa.Column("prob_severe", sa.Float(), nullable=False),
        sa.CheckConstraint("p10 <= p50 AND p50 <= p90", name="ck_forecasts_quantile_order"),
        sa.CheckConstraint("prob_very_poor BETWEEN 0 AND 1", name="ck_forecasts_prob_very_poor"),
        sa.CheckConstraint("prob_severe BETWEEN 0 AND 1", name="ck_forecasts_prob_severe"),
    )
    op.create_index("ix_forecasts_station_issued", "forecasts", ["station_id", "issued_at"])

    op.create_foreign_key(
        "fk_users_home_station_id_stations",
        "users",
        "stations",
        ["home_station_id"],
        ["id"],
        ondelete="SET NULL",
    )


def downgrade() -> None:
    op.drop_constraint("fk_users_home_station_id_stations", "users", type_="foreignkey")
    op.drop_index("ix_forecasts_station_issued", table_name="forecasts")
    op.drop_table("forecasts")
    op.drop_table("readings")
    op.drop_table("stations")
