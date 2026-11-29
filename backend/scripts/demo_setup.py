"""One-command demo setup.

Run from backend/ (after `alembic upgrade head`):
    python -m scripts.demo_setup                 # replay + demo users + sample complaints
    python -m scripts.demo_setup --skip-replay   # users + complaints only

1. Replays the real model's forecast issued "2025-12-10 18:00" IST into the database,
   using the existing ml.inference.predict code (needs the processed data and trained
   artifacts from the ML steps).
2. Creates (or resets) the demo users:
     citizen@vayora.demo / Demo@1234  (citizen)
     admin@vayora.demo   / Demo@1234  (admin)
3. Adds two sample complaints for the citizen with different statuses. The schema needs
   a photo, so a small generated placeholder PNG is stored for each.
Re-runnable: users are reused, and sample complaints are only added if missing.
"""
import argparse
import struct
import zlib

from sqlalchemy import select

from app.core.database import SessionLocal
from app.core.security import hash_password
from app.models.complaint import Complaint
from app.models.user import User
from app.services.complaint_service import nearest_station
from app.services.storage_service import save_complaint_photo

REPLAY_ISSUE_TIME = "2025-12-10 18:00"
PASSWORD = "Demo@1234"
USERS = [
    ("citizen@vayora.demo", "Demo Citizen", "citizen"),
    ("admin@vayora.demo", "Demo Admin", "admin"),
]
SAMPLES = [
    {
        "type": "garbage_burning",
        "description": "[demo] A heap of garbage and plastic has been burning beside the market road since the morning.",
        "lat": 28.6502,
        "lon": 77.3027,
        "address": "Near Anand Vihar ISBT, service road",
        "status": "in_progress",
        "admin_note": "Forwarded to the MCD sanitation team for Shahdara South zone.",
        "rgb": (176, 96, 52),
    },
    {
        "type": "construction_dust",
        "description": "[demo] Uncovered construction debris and no water sprinkling at the site; dust blows onto the road.",
        "lat": 28.7360,
        "lon": 77.1150,
        "address": "Rohini Sector 9, opposite the park",
        "status": "resolved",
        "admin_note": "Site inspected; covers and anti-smog sprinkling were put in place.",
        "rgb": (150, 140, 120),
    },
]


def placeholder_png(rgb: tuple[int, int, int], width: int = 320, height: int = 200) -> bytes:
    """A small vertical-gradient PNG, built with the standard library only."""
    r0, g0, b0 = rgb
    rows = []
    for y in range(height):
        f = 0.55 + 0.45 * (y / (height - 1))
        px = bytes((int(r0 * f), int(g0 * f), int(b0 * f)))
        rows.append(b"\x00" + px * width)  # filter type 0 per scanline

    def chunk(kind: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)

    header = struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)  # 8-bit RGB
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header) + chunk(b"IDAT", zlib.compress(b"".join(rows), 9)) + chunk(b"IEND", b"")


def run_replay() -> None:
    # The existing replay code, called step by step (same as `python -m ml.inference.predict --issue-time ...`).
    from ml.features.build_features import load_context
    from ml.inference.calibration import load_scale
    from ml.inference.predict import RECENT, forecast_station, load_models, parse_issue_time, write_db

    print(f"Replaying the forecast issued {REPLAY_ISSUE_TIME} IST ...")
    ctx = load_context()
    t = parse_issue_time(REPLAY_ISSUE_TIME, ctx)
    models = load_models()
    k = load_scale()
    forecasts = {st.code: forecast_station(ctx, st, t, models, k) for st in RECENT}
    write_db(t, forecasts)


def ensure_users() -> dict[str, User]:
    out: dict[str, User] = {}
    with SessionLocal() as db:
        for email, name, role in USERS:
            user = db.scalar(select(User).where(User.email == email))
            if user is None:
                user = User(email=email, full_name=name, role=role, password_hash=hash_password(PASSWORD))
                db.add(user)
                print(f"  created {email} ({role})")
            else:
                user.role = role
                user.password_hash = hash_password(PASSWORD)  # keep the demo login predictable
                print(f"  reset   {email} ({role})")
            db.commit()
            db.refresh(user)
            out[role] = user
    return out


def ensure_complaints(citizen: User) -> None:
    with SessionLocal() as db:
        existing = set(db.scalars(select(Complaint.description).where(Complaint.user_id == citizen.id)))
        for s in SAMPLES:
            if s["description"] in existing:
                print(f"  exists  {s['type']} ({s['status']})")
                continue
            station = nearest_station(db, s["lat"], s["lon"])
            photo_path = save_complaint_photo(placeholder_png(s["rgb"]), "png")
            db.add(Complaint(
                user_id=citizen.id,
                type=s["type"],
                description=s["description"],
                lat=s["lat"],
                lon=s["lon"],
                address=s["address"],
                nearest_station_id=station.id if station else None,
                photo_path=photo_path,
                status=s["status"],
                admin_note=s["admin_note"],
            ))
            print(f"  added   {s['type']} ({s['status']})")
        db.commit()


def main() -> None:
    parser = argparse.ArgumentParser(description="Set up the Vayora demo.")
    parser.add_argument("--skip-replay", action="store_true", help="don't re-run the replay forecast")
    args = parser.parse_args()

    if not args.skip_replay:
        run_replay()
    print("\nDemo users:")
    users = ensure_users()
    print("\nSample complaints:")
    ensure_complaints(users["citizen"])

    print("\n" + "=" * 52)
    print(" Vayora demo is ready. Open http://localhost:5173")
    print("=" * 52)
    print(f"  Citizen  citizen@vayora.demo  /  {PASSWORD}")
    print(f"  Admin    admin@vayora.demo    /  {PASSWORD}")
    if not args.skip_replay:
        print(f"  Replay   forecast issued {REPLAY_ISSUE_TIME} IST")
    print("=" * 52)


if __name__ == "__main__":
    main()
