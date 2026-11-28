"""Promote a user to admin (or back to citizen with --revoke).

Run from backend/:  python -m scripts.make_admin someone@example.com
                    python -m scripts.make_admin someone@example.com --revoke

The user must already have signed up. They need to sign in again (or reload the app)
for the new role to show in the UI.
"""
import argparse
import sys

from sqlalchemy import select

from app.core.database import SessionLocal
from app.models.user import User
from app.schemas.auth import normalize_email


def main() -> int:
    parser = argparse.ArgumentParser(description="Promote a user to admin.")
    parser.add_argument("email")
    parser.add_argument("--revoke", action="store_true", help="set the role back to citizen")
    args = parser.parse_args()

    email = normalize_email(args.email)
    role = "citizen" if args.revoke else "admin"
    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.email == email))
        if user is None:
            print(f"No user with email {email}. They need to sign up first.", file=sys.stderr)
            return 1
        if user.role == role:
            print(f"{user.full_name} <{user.email}> is already {role}.")
            return 0
        user.role = role
        db.commit()
        print(f"{user.full_name} <{user.email}> is now {role}.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
