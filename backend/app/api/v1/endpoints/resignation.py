from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import Optional
from pydantic import BaseModel

from app.core.database import get_db
from app.api.dependencies.auth import get_current_user
from app.models.user import User
from app.services import resignation_service

router = APIRouter()


def _admin_only_required(current_user: User = Depends(get_current_user)) -> User:
    if current_user.role != "admin":
        raise HTTPException(status_code=403, detail="Admin access required")
    return current_user


@router.get("/eligible-targets")
def get_eligible_targets(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return resignation_service.eligible_targets(current_user, db)


@router.get("/mine")
def get_mine(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return resignation_service.list_raised_by(current_user.id, db)


class RaiseResignationRequest(BaseModel):
    target_user_id: int
    reason: Optional[str] = None
    notice_days: int = 30


@router.post("/raise")
def raise_resignation(
    data: RaiseResignationRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    r = resignation_service.raise_resignation(current_user, data.target_user_id, data.reason, data.notice_days, db)
    return {"id": r.id, "status": r.status}


@router.get("/admin-queue")
def get_admin_queue(current_user: User = Depends(_admin_only_required), db: Session = Depends(get_db)):
    return resignation_service.list_admin_queue(db)


@router.post("/{resignation_id}/admin-approve")
def admin_approve(resignation_id: int, current_user: User = Depends(_admin_only_required), db: Session = Depends(get_db)):
    return resignation_service.admin_approve_resignation(resignation_id, db)


@router.post("/{resignation_id}/admin-reject")
def admin_reject(resignation_id: int, current_user: User = Depends(_admin_only_required), db: Session = Depends(get_db)):
    return resignation_service.admin_reject_resignation(resignation_id, db)
