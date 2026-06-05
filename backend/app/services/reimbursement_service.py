"""
Reimbursement Service — claim submission, listing, status updates.
"""

from datetime import datetime, timezone

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.user import User
from app.models.reimbursement import Reimbursement

VALID_STATUSES = {"submitted", "approved", "paid", "rejected"}


def list_my_reimbursements(user_id: int, db: Session) -> list[Reimbursement]:
    return (
        db.query(Reimbursement)
        .filter(Reimbursement.user_id == user_id)
        .order_by(Reimbursement.submitted_at.desc())
        .all()
    )


def create_reimbursement(user: User, data: dict, db: Session) -> Reimbursement:
    from app.core.email import send_email, new_claim_email_html
    claim = Reimbursement(user_id=user.id, **data)
    db.add(claim)
    db.commit()
    db.refresh(claim)
    employee_name = f"{user.first_name} {user.last_name}"
    hr_users = db.query(User).filter(
        User.role.in_(("hr", "product_owner")), User.is_active == True,  # noqa: E712
    ).all()
    html = new_claim_email_html(
        employee_name, data["claim_type"], float(data["amount"]),
        str(data["claim_date"]), data.get("description"),
    )
    for hr in hr_users:
        send_email(hr.email, f"New Expense Claim — {employee_name}", html)
    return claim


def update_reimbursement_status(claim_id: int, status: str, current_user: User, db: Session) -> Reimbursement:
    if current_user.role not in ("admin", "hr", "director"):
        raise HTTPException(status_code=403, detail="Access denied")
    if status not in VALID_STATUSES:
        raise HTTPException(status_code=400, detail=f"Invalid status: {status}")
    claim = db.query(Reimbursement).filter(Reimbursement.id == claim_id).first()
    if not claim:
        raise HTTPException(status_code=404, detail="Claim not found")
    claim.status = status
    if status == "paid" and not claim.paid_at:
        claim.paid_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(claim)
    return claim
