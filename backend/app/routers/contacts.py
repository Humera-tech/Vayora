"""Router: the signed-in user's trusted contacts (max 5), mounted under /api.

GET /contacts · POST /contacts · PATCH /contacts/{id} · DELETE /contacts/{id}
Another user's contact ids return 404.
"""
from fastapi import APIRouter, HTTPException, Response, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError

from app.core.deps import CurrentUser, DbSession
from app.models.sos import MAX_CONTACTS, TrustedContact
from app.models.user import User
from app.schemas.sos import ContactCreate, ContactOut, ContactUpdate

router = APIRouter(prefix="/contacts", tags=["contacts"])

LIMIT_REACHED = f"You can save up to {MAX_CONTACTS} trusted contacts. Remove one to add another."
DUPLICATE_PHONE = "You already have a contact with this phone number."


def _own(db: DbSession, contact_id: int, user: User) -> TrustedContact:
    c = db.get(TrustedContact, contact_id)
    if c is None or c.user_id != user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Contact not found.")
    return c


def _commit(db: DbSession) -> None:
    try:
        db.commit()
    except IntegrityError:  # unique (user_id, phone)
        db.rollback()
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=DUPLICATE_PHONE) from None


@router.get("", response_model=list[ContactOut])
def list_contacts(db: DbSession, user: CurrentUser) -> list[TrustedContact]:
    return list(db.scalars(select(TrustedContact).where(TrustedContact.user_id == user.id).order_by(TrustedContact.created_at)))


@router.post("", response_model=ContactOut, status_code=status.HTTP_201_CREATED)
def create_contact(body: ContactCreate, db: DbSession, user: CurrentUser) -> TrustedContact:
    # Lock the user row so two parallel requests can't both slip past the limit.
    db.execute(select(User.id).where(User.id == user.id).with_for_update())
    count = db.scalar(select(func.count()).select_from(TrustedContact).where(TrustedContact.user_id == user.id)) or 0
    if count >= MAX_CONTACTS:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=LIMIT_REACHED)
    contact = TrustedContact(user_id=user.id, **body.model_dump())
    db.add(contact)
    _commit(db)
    db.refresh(contact)
    return contact


@router.patch("/{contact_id}", response_model=ContactOut)
def update_contact(contact_id: int, body: ContactUpdate, db: DbSession, user: CurrentUser) -> TrustedContact:
    contact = _own(db, contact_id, user)
    changes = body.model_dump(exclude_unset=True)
    for required in ("name", "phone"):
        if required in changes and changes[required] is None:
            raise HTTPException(status_code=422, detail=f"The {required} can't be empty.")
    for field, value in changes.items():
        setattr(contact, field, value)
    _commit(db)
    db.refresh(contact)
    return contact


@router.delete("/{contact_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_contact(contact_id: int, db: DbSession, user: CurrentUser) -> Response:
    db.delete(_own(db, contact_id, user))
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
