from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List
from datetime import datetime, timezone

from app.core.database import get_db
from app.api.dependencies.auth import get_current_user
from app.core.email import send_email, new_claim_email_html
from app.models.user import User
from app.models.reimbursement import Reimbursement
from app.schemas.reimbursement import ReimbursementCreate, ReimbursementResponse, ReimbursementStatusUpdate

router = APIRouter()

VALID_STATUSES = {"submitted", "approved", "paid", "rejected"}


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

    employee_name = f"{current_user.first_name} {current_user.last_name}"
    hr_users = db.query(User).filter(
        User.role.in_(("hr", "product_owner")),
        User.is_active == True,  # noqa: E712
    ).all()
    html = new_claim_email_html(
        employee_name, data.claim_type, float(data.amount),
        str(data.claim_date), data.description,
    )
    for hr in hr_users:
        send_email(hr.email, f"New Expense Claim — {employee_name}", html)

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
    if data.status == "paid" and not claim.paid_at:
        claim.paid_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(claim)
    return claim
