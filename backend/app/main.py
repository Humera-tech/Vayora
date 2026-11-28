"""Vayora FastAPI application entry point.

Phase 2: CORS for the Vite dev origin, /api/health and the auth router.
Phase 3: stations and forecast routers.
TODO (later phases): include the remaining routers, start APScheduler.
"""
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.routers import auth, forecast, stations

app = FastAPI(title="Vayora API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=False,  # auth uses a Bearer header, not cookies
    allow_methods=["*"],
    allow_headers=["Authorization", "Content-Type"],
)

app.include_router(auth.router, prefix="/api")
app.include_router(stations.router, prefix="/api")
app.include_router(forecast.router, prefix="/api")


@app.get("/api/health")
def health() -> dict[str, str]:
    """Simple liveness probe."""
    return {"status": "ok"}
