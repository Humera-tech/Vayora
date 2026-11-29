"""create forecast_log (append-only log of live forecasts, verified against actuals)

Revision ID: 0006
Revises: 0005
Create Date: 2026-11-30
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0006"
down_revision: str | None = "0005"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "forecast_log",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("station_id", sa.Integer(), sa.ForeignKey("stations.id", ondelete="CASCADE"), nullable=False),
        sa.Column("issued_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("target_ts", sa.DateTime(timezone=True), nullable=False),
        sa.Column("horizon_h", sa.SmallInteger(), nullable=False),
        sa.Column("p10", sa.Float(), nullable=False),
        sa.Column("p50", sa.Float(), nullable=False),
        sa.Column("p90", sa.Float(), nullable=False),
        sa.Column("prob_very_poor", sa.Float(), nullable=False),
        sa.Column("prob_severe", sa.Float(), nullable=False),
        sa.Column("aqi_at_issue", sa.Float(), nullable=True),
        sa.Column("actual_aqi", sa.Integer(), nullable=True),
        sa.Column("verified_at", sa.DateTime(timezone=True), nullable=True),
        sa.UniqueConstraint("station_id", "issued_at", "target_ts", name="uq_forecast_log_station_issue_target"),
    )
    op.create_index("ix_forecast_log_target_ts", "forecast_log", ["target_ts"])


def downgrade() -> None:
    op.drop_index("ix_forecast_log_target_ts", table_name="forecast_log")
    op.drop_table("forecast_log")
