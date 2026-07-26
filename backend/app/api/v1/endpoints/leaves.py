from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from sqlalchemy.orm import Session
from datetime import datetime
from typing import Optional
from pydantic import BaseModel
import uuid

from app.core.database import get_db
from app.api.dependencies.auth import get_current_user
from app.core.email import send_email, new_leave_request_email_html, leave_manager_notify_html, leave_pm_action_html
from app.models.user import User
from app.core.storage import upload_file
from app.core.permissions import validate_document_upload
from app.services.leave_service import (
    get_or_create_balance, balance_dict, _BALANCE_MAP,
    list_my_leaves, apply_leave, cancel_leave, find_manager_and_pm, get_holidays,
)

router = APIRouter()

# Re-export for backward compatibility with hr.py and pm.py imports
get_or_create_balance = get_or_create_balance
_balance_dict = balance_dict


class LeaveRequest(BaseModel):
    leave_type: str = "casual"
    start_date: str
    end_date: str
    specific_dates: Optional[list[str]] = None
    reason: Optional[str] = None
    destination: Optional[str] = None
    document_url: Optional[str] = None
    is_half_day: bool = False
    half_day_session: Optional[str] = None


@router.get("/holidays")
def get_holidays_route(
    year: int = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    from datetime import datetime as _dt
    y = year or _dt.now().year
    work_location = getattr(current_user.profile, "work_location", None) if current_user.profile else None
    return get_holidays(y, db, work_location=work_location)


@router.get("/balance")
def get_balance(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    year = datetime.now().year
    balance = get_or_create_balance(current_user, year, db)
    return balance_dict(balance, user=current_user, db=db)


@router.get("/my")
def my_leaves(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return list_my_leaves(current_user.id, db)


@router.post("/upload-document")
async def upload_leave_document(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
):
    max_size = 5 * 1024 * 1024  # 5 MB
    data = await file.read()
    if len(data) > max_size:
        raise HTTPException(status_code=400, detail="File too large. Maximum allowed size is 5 MB.")
    # Validate by magic bytes, not the client-supplied Content-Type header —
    # matches the pattern already used by every other upload endpoint.
    ext = validate_document_upload(data, {"pdf", "jpeg", "png"})
    content_type = "application/pdf" if ext == "pdf" else ("image/jpeg" if ext == "jpg" else "image/png")
    object_name = f"leave-docs/{current_user.id}/{uuid.uuid4()}.{ext}"
    url = upload_file(object_name, data, content_type)
    return {"document_url": url}


@router.post("/")
def apply_leave_route(
    data: LeaveRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not data.reason or not data.reason.strip():
        raise HTTPException(status_code=422, detail="Reason is required.")
    if data.leave_type.lower() == "office_tour":
        if not data.destination or not data.destination.strip():
            raise HTTPException(status_code=422, detail="Destination is required for Sales Field Work applications.")

    lv = apply_leave(
        user=current_user,
        leave_type=data.leave_type,
        start_date=data.start_date,
        end_date=data.end_date,
        specific_dates=data.specific_dates,
        reason=data.reason,
        destination=data.destination,
        document_url=data.document_url,
        is_half_day=data.is_half_day,
        half_day_session=data.half_day_session,
        db=db,
    )

    employee_name = f"{current_user.first_name} {current_user.last_name}"
    immediate_manager, pm = find_manager_and_pm(current_user.id, db)

    reason_for_email = data.reason
    if lv.leave_type == "office_tour" and data.destination:
        reason_for_email = f"Destination: {data.destination.strip()} | {data.reason}"

    from app.services.notification_service import push as push_notif

    leave_type_label = lv.leave_type.replace('_', ' ').title()
    notif_body = (
        f"{employee_name} applied for {leave_type_label} leave "
        f"({lv.start_date.isoformat()} to {lv.end_date.isoformat()})."
    )

    subject_prefix = "Sales Field Work Approval Required" if lv.leave_type == "office_tour" else "Leave Approval Required"
    if pm:
        if immediate_manager and immediate_manager.email and immediate_manager.id != pm.id:
            send_email(
                immediate_manager.email,
                f"Leave Request — {employee_name} (FYI)",
                leave_manager_notify_html(employee_name, lv.leave_type, lv.start_date.isoformat(), lv.end_date.isoformat(), lv.working_days or 1, reason_for_email),
            )
        pm_title = f"{subject_prefix} — {employee_name}"
        send_email(
            pm.email,
            pm_title,
            leave_pm_action_html(employee_name, lv.leave_type, lv.start_date.isoformat(), lv.end_date.isoformat(), lv.working_days or 1, reason_for_email),
        )
        push_notif(db, pm.id, title=pm_title, body=notif_body, notif_type="leave", related_id=lv.id)

    # HR is always notified alongside the PM (not only as a fallback when no
    # PM is found) — leave visibility for HR shouldn't depend on hierarchy.
    hr_users = db.query(User).filter(
        User.role.in_(("hr", "product_owner")), User.is_active == True,  # noqa: E712
    ).all()
    hr_html = new_leave_request_email_html(
        employee_name, lv.leave_type, lv.start_date.isoformat(), lv.end_date.isoformat(),
        lv.working_days or 1, reason_for_email,
    )
    for hr in hr_users:
        hr_title = f"New {leave_type_label} Request — {employee_name}"
        send_email(hr.email, hr_title, hr_html)
        push_notif(db, hr.id, title=hr_title, body=notif_body, notif_type="leave", related_id=lv.id)

    db.commit()

    return {
        "id": lv.id, "leave_type": lv.leave_type,
        "start_date": lv.start_date.isoformat(), "end_date": lv.end_date.isoformat(),
        "status": lv.status,
    }


@router.delete("/{leave_id}")
def cancel_leave_route(
    leave_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return cancel_leave(leave_id, current_user.id, db)
