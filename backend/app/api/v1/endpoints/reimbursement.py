from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List

from app.core.database import get_db
from app.api.dependencies.auth import get_current_user
from app.models.user import User
from app.models.reimbursement import Reimbursement
from app.schemas.reimbursement import ReimbursementCreate, ReimbursementResponse, ReimbursementStatusUpdate

router = APIRouter()

VALID_STATUSES = {"submitted", "manager_approved", "finance_approved", "paid"}


@router.get("/my", response_model=List[ReimbursementResponse])
def list_my_reimbursements(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return (
        db.query(Reimbursement)
        .filter(Reimbursement.user_id == current_user.id)
        .order_by(Reimbursement.submitted_at.desc())
        .all()
    )


@router.post("/", response_model=ReimbursementResponse)
def create_reimbursement(
    data: ReimbursementCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    claim = Reimbursement(user_id=current_user.id, **data.model_dump())
    db.add(claim)
    db.commit()
    db.refresh(claim)
    return claim


@router.patch("/{claim_id}/status", response_model=ReimbursementResponse)
def update_status(
    claim_id: int,
    data: ReimbursementStatusUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role not in ("admin", "hr", "director"):
        raise HTTPException(status_code=403, detail="Access denied")
    if data.status not in VALID_STATUSES:
        raise HTTPException(status_code=400, detail=f"Invalid status: {data.status}")
    claim = db.query(Reimbursement).filter(Reimbursement.id == claim_id).first()
    if not claim:
        raise HTTPException(status_code=404, detail="Claim not found")
    claim.status = data.status
    db.commit()
    db.refresh(claim)
    return claim
