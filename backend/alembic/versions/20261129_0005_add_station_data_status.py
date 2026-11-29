"""add stations.data_status (live / stale / no_data; NULL = not live data)

Revision ID: 0005
Revises: 0004
Create Date: 2026-11-29
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0005"
down_revision: str | None = "0004"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("stations", sa.Column("data_status", sa.String(length=10), nullable=True))
    op.create_check_constraint(
        "ck_stations_data_status", "stations", "data_status IS NULL OR data_status IN ('live', 'stale', 'no_data')"
    )


def downgrade() -> None:
    op.drop_constraint("ck_stations_data_status", "stations", type_="check")
    op.drop_column("stations", "data_status")
