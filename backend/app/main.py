"""Vayora FastAPI application entry point.

Phase 1: only a health check so the dev server can start.
TODO (Phase 2): CORS for the Vite dev origin, include routers, start APScheduler.
"""
from fastapi import FastAPI

app = FastAPI(title="Vayora API", version="0.1.0")


@app.get("/api/health")
def health() -> dict[str, str]:
    """Simple liveness probe."""
    return {"status": "ok"}
