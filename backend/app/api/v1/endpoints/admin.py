import secrets
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import Optional
from pydantic import BaseModel, EmailStr
from app.core.database import get_db
from app.models.user import User
from app.models.registration_token import RegistrationToken
from app.api.dependencies.auth import get_current_user

router = APIRouter()

# Every self-registerable role now requires a token bound to a specific email.
ROLES_REQUIRING_TOKEN = {"employee", "intern", "contractor", "hr", "product_owner", "project_manager", "it_manager"}


def require_admin(current_user: User = Depends(get_current_user)) -> User:
    if current_user.role not in ("admin", "product_owner"):
        raise HTTPException(status_code=403, detail="Admin access required")
    return current_user


class CreateTokenRequest(BaseModel):
    role: str
    email: EmailStr
    label: Optional[str] = None


class TokenOut(BaseModel):
    id: int
    token: str
    role: str
    email: str
    label: Optional[str]
    is_used: bool
    created_at: Optional[str]

    model_config = {"from_attributes": True}


@router.post("/tokens", response_model=TokenOut)
def create_registration_token(
    payload: CreateTokenRequest,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    if payload.role not in ROLES_REQUIRING_TOKEN:
        raise HTTPException(
            status_code=400,
            detail=f"Token role must be one of: {', '.join(sorted(ROLES_REQUIRING_TOKEN))}"
        )
    token_value = secrets.token_urlsafe(32)
    token = RegistrationToken(
        token=token_value,
        role=payload.role,
        email=payload.email.strip().lower(),
        label=payload.label,
        created_by=admin.id,
    )
    db.add(token)
    db.commit()
    db.refresh(token)
    return {
        "id": token.id,
        "token": token.token,
        "role": token.role,
        "email": token.email,
        "label": token.label,
        "is_used": token.is_used,
        "created_at": token.created_at.isoformat() if token.created_at else None,
    }


@router.get("/tokens")
def list_tokens(
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    tokens = db.query(RegistrationToken).order_by(RegistrationToken.created_at.desc()).all()
    return [
        {
            "id": t.id,
            "token": t.token,
            "role": t.role,
            "email": t.email,
            "label": t.label,
            "is_used": t.is_used,
            "created_at": t.created_at.isoformat() if t.created_at else None,
        }
        for t in tokens
    ]


@router.delete("/tokens/{token_id}")
def delete_token(
    token_id: int,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    token = db.query(RegistrationToken).filter(RegistrationToken.id == token_id).first()
    if not token:
        raise HTTPException(status_code=404, detail="Token not found")
    if token.is_used:
        raise HTTPException(status_code=400, detail="Cannot delete a token that has already been used")
    db.delete(token)
    db.commit()
    return {"message": "Token deleted successfully"}
