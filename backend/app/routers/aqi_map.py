"""Router: GET /map/surface?offset_h=0|24|48|72 — station values + interpolated AQI grid."""
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query

from app.core.deps import CurrentUser, DbSession
from app.schemas.map import MapSurface
from app.services.map_service import OFFSETS, map_surface

router = APIRouter(prefix="/map", tags=["map"])


@router.get("/surface", response_model=MapSurface)
def get_surface(db: DbSession, _user: CurrentUser, offset_h: Annotated[int, Query()] = 0) -> dict:
    if offset_h not in OFFSETS:
        raise HTTPException(status_code=422, detail="offset_h must be 0, 24, 48 or 72.")
    return map_surface(db, offset_h)
