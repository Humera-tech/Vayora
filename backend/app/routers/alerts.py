"""Router: GET /alerts — active Very Poor / Severe alerts from the latest forecasts.

TODO (later phase): POST/DELETE /subscriptions.
"""
from fastapi import APIRouter

from app.core.deps import CurrentUser, DbSession
from app.schemas.alert import AlertsResponse
from app.services.alert_engine import generate_alerts

router = APIRouter(prefix="/alerts", tags=["alerts"])


@router.get("", response_model=AlertsResponse)
def list_alerts(db: DbSession, _user: CurrentUser) -> dict:
    return generate_alerts(db)
