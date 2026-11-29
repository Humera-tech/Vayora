"""Vayora FastAPI application entry point.

Phase 2: CORS for the Vite dev origin, /api/health and the auth router.
Phase 3: stations and forecast routers.
Phase 4: complaints + admin routers. uploads/ is deliberately NOT mounted as static
files; photos go through the authorised /api/complaints/{id}/photo endpoint.
Phase 5: trusted contacts + SOS.
Phase 6: AQI map surface + forecast alerts.
Phase 7: public read-only endpoints for the landing page.
Planning: /plan/best-times (outdoor timing) and /route/compare (safer routes).
Exposure: /exposure (personal last/next 24 h exposure).
Live data: with LIVE_MODE=true the lifespan starts the hourly OpenAQ + forecast refresh
(app/scheduler/jobs.py). Run a single uvicorn worker so the job runs once.
"""
import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.core.config import settings
from app.routers import (
    admin,
    alerts,
    aqi_map,
    auth,
    complaints,
    contacts,
    exposure,
    forecast,
    model,
    plan,
    public,
    route,
    sos,
    stations,
)

@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    if settings.LIVE_MODE:
        from app.scheduler.jobs import start_scheduler

        start_scheduler()
    yield
    if settings.LIVE_MODE:
        from app.scheduler.jobs import shutdown_scheduler

        shutdown_scheduler()


app = FastAPI(title="Vayora API", version="0.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=False,  # auth uses a Bearer header, not cookies
    allow_methods=["*"],
    allow_headers=["Authorization", "Content-Type"],
)

log = logging.getLogger("vayora")


@app.exception_handler(Exception)
async def unhandled_exception(request: Request, exc: Exception) -> JSONResponse:
    """Any uncaught error -> JSON 500 with CORS headers + the full traceback in the log.

    Starlette runs this handler in its outermost middleware, i.e. OUTSIDE CORSMiddleware,
    so the CORS headers are added here; otherwise the browser reports a crash as a
    misleading CORS error.
    """
    log.error("Unhandled error on %s %s", request.method, request.url.path, exc_info=exc)
    headers: dict[str, str] = {"Vary": "Origin"}
    origin = request.headers.get("origin", "").rstrip("/")
    if origin and ("*" in settings.cors_origins or origin in settings.cors_origins):
        headers["Access-Control-Allow-Origin"] = origin
    return JSONResponse(status_code=500, content={"detail": "Internal server error"}, headers=headers)

app.include_router(auth.router, prefix="/api")
app.include_router(stations.router, prefix="/api")
app.include_router(forecast.router, prefix="/api")
app.include_router(complaints.router, prefix="/api")
app.include_router(admin.router, prefix="/api")
app.include_router(model.router, prefix="/api")
app.include_router(contacts.router, prefix="/api")
app.include_router(sos.router, prefix="/api")
app.include_router(aqi_map.router, prefix="/api")
app.include_router(alerts.router, prefix="/api")
app.include_router(public.router, prefix="/api")
app.include_router(plan.router, prefix="/api")
app.include_router(route.router, prefix="/api")
app.include_router(exposure.router, prefix="/api")


@app.get("/api/health")
def health() -> dict[str, str]:
    """Simple liveness probe."""
    return {"status": "ok"}
