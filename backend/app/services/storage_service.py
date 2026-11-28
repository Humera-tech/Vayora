"""Service: store and locate complaint photos under backend/uploads/complaints/.

- At most 5 MB, read in chunks so an oversized upload is rejected without buffering it.
- The type is decided from the file's signature bytes (JPEG, PNG or WebP), not from
  the filename or the browser-supplied Content-Type.
- Files get a random name; the client's filename is never used on disk.
- uploads/ is not mounted as static files; photos are served by an authorised endpoint.
"""
import secrets
from pathlib import Path

from fastapi import HTTPException, UploadFile, status

from app.core.config import BACKEND_DIR

UPLOAD_ROOT = (BACKEND_DIR / "uploads").resolve()
COMPLAINT_DIR = "complaints"
MAX_PHOTO_BYTES = 5 * 1024 * 1024
CHUNK = 64 * 1024

MEDIA_TYPES = {"jpg": "image/jpeg", "png": "image/png", "webp": "image/webp"}

PHOTO_TOO_LARGE = "The photo must be 5 MB or smaller."
PHOTO_BAD_TYPE = "The photo must be a JPG, PNG or WebP image."
PHOTO_EMPTY = "Please attach a photo."


def sniff_image_type(head: bytes) -> str | None:
    """'jpg' | 'png' | 'webp' from the first bytes, or None."""
    if head.startswith(b"\xff\xd8\xff"):
        return "jpg"
    if head.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png"
    if len(head) >= 12 and head[:4] == b"RIFF" and head[8:12] == b"WEBP":
        return "webp"
    return None


async def read_photo(upload: UploadFile) -> tuple[bytes, str]:
    """Return (bytes, extension) or raise 413/415/422 with a friendly message."""
    data = bytearray()
    while chunk := await upload.read(CHUNK):
        data.extend(chunk)
        if len(data) > MAX_PHOTO_BYTES:
            raise HTTPException(status_code=413, detail=PHOTO_TOO_LARGE)
    if not data:
        raise HTTPException(status_code=422, detail=PHOTO_EMPTY)
    ext = sniff_image_type(bytes(data[:16]))
    if ext is None:
        raise HTTPException(status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE, detail=PHOTO_BAD_TYPE)
    return bytes(data), ext


def save_complaint_photo(data: bytes, ext: str) -> str:
    """Write the photo under a random name; returns the path relative to uploads/."""
    folder = UPLOAD_ROOT / COMPLAINT_DIR
    folder.mkdir(parents=True, exist_ok=True)
    name = f"{secrets.token_hex(16)}.{ext}"
    (folder / name).write_bytes(data)
    return f"{COMPLAINT_DIR}/{name}"


def resolve_photo(relative: str) -> Path | None:
    """Absolute path of a stored photo, or None if missing or outside uploads/."""
    path = (UPLOAD_ROOT / relative).resolve()
    if not path.is_relative_to(UPLOAD_ROOT) or not path.is_file():
        return None
    return path


def delete_photo(relative: str) -> None:
    path = resolve_photo(relative)
    if path is not None:
        path.unlink(missing_ok=True)


def media_type_for(path: Path) -> str:
    return MEDIA_TYPES.get(path.suffix.lstrip(".").lower(), "application/octet-stream")
