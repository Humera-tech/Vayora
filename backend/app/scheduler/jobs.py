"""Live-data refresh job: OpenAQ ingest + live forecast, hourly at :10 IST when LIVE_MODE=true.

- start_scheduler() / shutdown_scheduler() are called from the app lifespan (main.py).
- trigger_refresh() runs the same job once in a background thread (admin button).
- Only one refresh runs at a time (a lock); a scheduled run that finds one already
  running is skipped. refresh_status() reports the last run for the admin console.

Runs inside the API process, so start uvicorn with a single worker. The ML code is
imported lazily so the API starts fast and works without the ML dependencies loaded.
"""
import logging
import threading
from datetime import datetime, timezone

from apscheduler.schedulers.background import BackgroundScheduler
from apscheduler.triggers.cron import CronTrigger

log = logging.getLogger("vayora.scheduler")

JOB_ID = "live-refresh"
TIMEZONE = "Asia/Kolkata"

_lock = threading.Lock()
_state: dict = {
    "running": False,
    "trigger": None,
    "last_started": None,
    "last_finished": None,
    "last_ok": None,
    "last_message": None,
    "issued_at": None,
}
_scheduler: BackgroundScheduler | None = None


def _now() -> datetime:
    return datetime.now(timezone.utc)


def run_live_refresh(trigger: str = "schedule") -> bool:
    """Fetch live AQI, forecast, write the DB. Returns False if a run was already in progress."""
    if not _lock.acquire(blocking=False):
        log.info("live refresh (%s) skipped: another run is in progress", trigger)
        return False
    _state.update(running=True, trigger=trigger, last_started=_now())
    try:
        from ml.inference.predict_live import run  # heavy imports: pandas, lightgbm

        result = run(fetch=True, write=True, verbose=True)
        counts = {s: sum(1 for v in result["stations"].values() if v["status"] == s) for s in ("live", "stale", "no_data")}
        _state.update(
            last_ok=True,
            issued_at=result["issued_at"],
            last_message=f"Forecast issued {result['issued_at'][:16].replace('T', ' ')} IST · "
            f"{counts['live']} live, {counts['stale']} stale, {counts['no_data']} no data.",
        )
        _invalidate_caches()
    except BaseException as exc:  # SystemExit from the ML scripts must not kill the thread silently
        log.exception("live refresh failed")
        _state.update(last_ok=False, last_message=f"{type(exc).__name__}: {exc}"[:500])
    finally:
        _state.update(running=False, last_finished=_now())
        _lock.release()
    return True


def _invalidate_caches() -> None:
    """The landing payload is cached in-process for 5 minutes; drop it after a refresh."""
    try:
        from app.routers import public

        with public._cache_lock:
            public._cache.update(at=0.0, data=None)
    except Exception:  # noqa: BLE001 - cache invalidation is best-effort
        pass


def trigger_refresh() -> bool:
    """Start one refresh in a background thread. False if one is already running."""
    if _state["running"] or _lock.locked():
        return False
    threading.Thread(target=run_live_refresh, args=("manual",), name="live-refresh-manual", daemon=True).start()
    return True


def refresh_status() -> dict:
    job = _scheduler.get_job(JOB_ID) if _scheduler else None
    return {**_state, "scheduled": job is not None, "next_run": job.next_run_time if job else None}


def start_scheduler() -> None:
    global _scheduler
    if _scheduler is not None:
        return
    _scheduler = BackgroundScheduler(timezone=TIMEZONE)
    _scheduler.add_job(
        run_live_refresh,
        CronTrigger(minute=10, timezone=TIMEZONE),
        id=JOB_ID,
        max_instances=1,
        coalesce=True,
        misfire_grace_time=15 * 60,
        replace_existing=True,
    )
    _scheduler.start()
    log.info("live refresh scheduled hourly at :10 IST")


def shutdown_scheduler() -> None:
    global _scheduler
    if _scheduler is not None:
        _scheduler.shutdown(wait=False)
        _scheduler = None
