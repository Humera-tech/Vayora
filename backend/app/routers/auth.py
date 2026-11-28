"""Router: signup, login, me (+ PATCH /users/me). Phase 2.

TODO: implement.
"""

from fastapi import APIRouter

router = APIRouter(prefix="/auth", tags=["auth"])
