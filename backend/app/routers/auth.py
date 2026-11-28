"""Router: signup, login, me, forgot-password, reset-password (mounted under /api)."""
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, HTTPException, status
from sqlalchemy import func, select, update
from sqlalchemy.exc import IntegrityError

from app.core.config import settings
from app.core.deps import CurrentUser, DbSession
from app.core.security import (
    burn_password_check,
    create_access_token,
    generate_reset_token,
    hash_password,
    hash_reset_token,
    verify_password,
)
from app.models.password_reset import PasswordReset
from app.models.user import User
from app.schemas.auth import (
    AuthResponse,
    ForgotPasswordRequest,
    LoginRequest,
    MessageResponse,
    ResetPasswordRequest,
    SignupRequest,
    normalize_email,
)
from app.schemas.user import UserOut

router = APIRouter(prefix="/auth", tags=["auth"])

EMAIL_TAKEN = "An account with this email already exists."
INVALID_CREDENTIALS = "Invalid email or password"
FORGOT_RESPONSE = "If an account exists for that email, a password reset link has been sent."
INVALID_RESET = "This reset link is invalid or has expired. Please request a new one."


def _auth_response(user: User) -> AuthResponse:
    return AuthResponse(access_token=create_access_token(user.id), user=UserOut.model_validate(user))


@router.post("/signup", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
def signup(body: SignupRequest, db: DbSession) -> AuthResponse:
    if db.scalar(select(User.id).where(User.email == body.email)) is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=EMAIL_TAKEN)

    user = User(full_name=body.full_name, email=body.email, password_hash=hash_password(body.password))
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        # Two signups for the same email raced past the check above.
        db.rollback()
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=EMAIL_TAKEN) from None
    db.refresh(user)
    return _auth_response(user)


@router.post("/login", response_model=AuthResponse)
def login(body: LoginRequest, db: DbSession) -> AuthResponse:
    user = db.scalar(select(User).where(User.email == normalize_email(body.email)))
    if user is None:
        burn_password_check(body.password)
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=INVALID_CREDENTIALS)
    if not verify_password(body.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=INVALID_CREDENTIALS)
    return _auth_response(user)


@router.get("/me", response_model=UserOut)
def me(user: CurrentUser) -> User:
    return user


@router.post("/forgot-password", response_model=MessageResponse)
def forgot_password(body: ForgotPasswordRequest, db: DbSession) -> MessageResponse:
    user = db.scalar(select(User).where(User.email == normalize_email(body.email)))
    if user is not None:
        # Only the newest link should work: retire any earlier unused ones.
        db.execute(
            update(PasswordReset)
            .where(PasswordReset.user_id == user.id, PasswordReset.used.is_(False))
            .values(used=True)
        )
        raw_token, token_hash = generate_reset_token()
        db.add(
            PasswordReset(
                user_id=user.id,
                token_hash=token_hash,
                expires_at=datetime.now(timezone.utc)
                + timedelta(minutes=settings.PASSWORD_RESET_EXPIRE_MINUTES),
            )
        )
        db.commit()
        # Dev stand-in for sending an email.
        link = f"{settings.FRONTEND_URL}/reset-password?token={raw_token}"
        print(f"\n[password reset] {user.email}\n  {link}\n", flush=True)
    return MessageResponse(message=FORGOT_RESPONSE)


@router.post("/reset-password", response_model=MessageResponse)
def reset_password(body: ResetPasswordRequest, db: DbSession) -> MessageResponse:
    reset = db.scalar(
        select(PasswordReset)
        .where(
            PasswordReset.token_hash == hash_reset_token(body.token),
            PasswordReset.used.is_(False),
            PasswordReset.expires_at > func.now(),
        )
        .with_for_update()  # a token can't be redeemed twice concurrently
    )
    if reset is None:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=INVALID_RESET)

    user = db.get(User, reset.user_id)
    if user is None:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=INVALID_RESET)

    user.password_hash = hash_password(body.new_password)
    db.execute(
        update(PasswordReset)
        .where(PasswordReset.user_id == user.id, PasswordReset.used.is_(False))
        .values(used=True)
    )
    db.commit()
    return MessageResponse(message="Your password has been updated. You can now sign in.")
