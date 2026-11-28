"""Pydantic v2 schemas for auth.

Password rules mirror the frontend: at least 8 characters with a letter and a number,
and at most 72 bytes (bcrypt's limit).
"""
import re

from email_validator import EmailNotValidError, validate_email
from pydantic import BaseModel, EmailStr, Field, field_validator

from app.schemas.user import UserOut


def normalize_email(value: str) -> str:
    """Canonical form used for storage and lookup: normalized, then lowercased."""
    value = value.strip()
    try:
        value = validate_email(value, check_deliverability=False).normalized
    except EmailNotValidError:
        pass
    return value.lower()


def check_password_strength(password: str) -> str:
    if len(password) < 8:
        raise ValueError("Password must be at least 8 characters.")
    if len(password.encode("utf-8")) > 72:
        raise ValueError("Password must be 72 bytes or fewer.")
    if not re.search(r"[A-Za-z]", password) or not re.search(r"\d", password):
        raise ValueError("Password must include a letter and a number.")
    return password


class SignupRequest(BaseModel):
    full_name: str
    email: EmailStr
    password: str

    @field_validator("full_name")
    @classmethod
    def _name(cls, v: str) -> str:
        v = " ".join(v.split())
        if len(v) < 2:
            raise ValueError("Name must be at least 2 characters.")
        if len(v) > 80:
            raise ValueError("Name must be 80 characters or fewer.")
        return v

    @field_validator("email")
    @classmethod
    def _email(cls, v: str) -> str:
        return normalize_email(v)

    @field_validator("password")
    @classmethod
    def _password(cls, v: str) -> str:
        return check_password_strength(v)


class LoginRequest(BaseModel):
    # Plain str (not EmailStr) so a malformed email gets the same generic error as a wrong one.
    email: str = Field(max_length=320)
    password: str = Field(max_length=1024)


class ForgotPasswordRequest(BaseModel):
    email: str = Field(max_length=320)


class ResetPasswordRequest(BaseModel):
    token: str = Field(min_length=1, max_length=256)
    new_password: str

    @field_validator("new_password")
    @classmethod
    def _password(cls, v: str) -> str:
        return check_password_strength(v)


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class MessageResponse(BaseModel):
    message: str
