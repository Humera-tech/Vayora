"""remove Telegram: drop trusted_contacts.telegram_chat_id; sos_events "links_only" -> "prepared"

SOS is now WhatsApp / SMS / copy only, sent from the user's own phone. New events use
status "prepared"; old "sent" rows are kept as history.

Revision ID: 0007
Revises: 0006
Create Date: 2026-11-30
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0007"
down_revision: str | None = "0006"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.drop_column("trusted_contacts", "telegram_chat_id")
    op.drop_constraint("ck_sos_events_status", "sos_events", type_="check")
    op.execute("UPDATE sos_events SET status = 'prepared' WHERE status = 'links_only'")
    op.create_check_constraint("ck_sos_events_status", "sos_events", "status IN ('prepared', 'sent')")


def downgrade() -> None:
    op.drop_constraint("ck_sos_events_status", "sos_events", type_="check")
    op.execute("UPDATE sos_events SET status = 'links_only' WHERE status = 'prepared'")
    op.create_check_constraint("ck_sos_events_status", "sos_events", "status IN ('sent', 'links_only')")
    op.add_column("trusted_contacts", sa.Column("telegram_chat_id", sa.String(length=32), nullable=True))
