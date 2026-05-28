from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from datetime import date
from typing import Optional
from pydantic import BaseModel

from app.core.database import get_db
from app.api.dependencies.auth import get_current_user
from app.core.email import send_email, new_leave_request_email_html
from app.models.user import User
from app.models.leave import Leave

router = APIRouter()


class LeaveRequest(BaseModel):
    leave_type: str = "casual"
    start_date: str
    end_date: str
    reason: Optional[str] = None


@router.get("/my")
def my_leaves(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    leaves = (
        db.query(Leave)
        .filter(Leave.user_id == current_user.id)
        .order_by(Leave.id.desc())
        .all()
    )
    return [
        {
            "id": lv.id,
            "leave_type": lv.leave_type,
            "start_date": lv.start_date.isoformat(),
            "end_date": lv.end_date.isoformat(),
            "reason": lv.reason,
            "status": lv.status,
            "days": (lv.end_date - lv.start_date).days + 1,
        }
        for lv in leaves
    ]


@router.post("/")
def apply_leave(
    data: LeaveRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        start = date.fromisoformat(data.start_date)
        end = date.fromisoformat(data.end_date)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid date format")
    if end < start:
        raise HTTPException(status_code=400, detail="End date must be on or after start date")

    lv = Leave(
        user_id=current_user.id,
        leave_type=data.leave_type,
        start_date=start,
        end_date=end,
        reason=data.reason,
        status="pending",
    )
    db.add(lv)
    db.commit()
    db.refresh(lv)

    # Notify all HR users about the new request
    hr_users = db.query(User).filter(
        User.role.in_(("hr", "product_owner")),
        User.is_active == True,  # noqa: E712
    ).all()
    employee_name = f"{current_user.first_name} {current_user.last_name}"
    days = (end - start).days + 1
    html = new_leave_request_email_html(
        employee_name, data.leave_type,
        start.isoformat(), end.isoformat(),
        days, data.reason,
    )
    for hr in hr_users:
        send_email(hr.email, f"New Leave Request — {employee_name}", html)

    return {
        "id": lv.id,
        "leave_type": lv.leave_type,
        "start_date": lv.start_date.isoformat(),
        "end_date": lv.end_date.isoformat(),
        "status": lv.status,
    }


@router.delete("/{leave_id}")
def cancel_leave(
    leave_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    lv = db.query(Leave).filter(Leave.id == leave_id, Leave.user_id == current_user.id).first()
    if not lv:
        raise HTTPException(status_code=404, detail="Leave not found")
    if lv.status != "pending":
        raise HTTPException(status_code=400, detail="Only pending leaves can be cancelled")
    db.delete(lv)
    db.commit()
    return {"status": "cancelled"}
