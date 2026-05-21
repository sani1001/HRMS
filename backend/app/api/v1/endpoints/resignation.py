from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from datetime import datetime, timezone, timedelta
from app.core.database import get_db
from app.api.dependencies.auth import get_current_user
from app.models.user import User
from app.models.resignation import Resignation
from app.schemas.resignation import ResignationSubmit, ResignationResponse, ResignationAdminView
from app.utils.email import send_resignation_notification, send_resignation_accepted, send_resignation_withdrawn

router = APIRouter()


def _get_hr_pm_emails(db: Session) -> list[str]:
    recipients = db.query(User).filter(
        User.role.in_(["hr", "project_manager"]),
        User.is_active == True,
    ).all()
    return [u.email for u in recipients]


# ── Employee endpoints ─────────────────────────────────────────────────

@router.post("/submit", response_model=ResignationResponse)
def submit_resignation(
    body: ResignationSubmit,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    existing = db.query(Resignation).filter(
        Resignation.user_id == current_user.id,
        Resignation.status.in_(["pending", "accepted"]),
    ).first()
    if existing:
        raise HTTPException(status_code=400, detail="You already have an active resignation")

    res = Resignation(
        user_id=current_user.id,
        reason=body.reason,
        notice_days=body.notice_days,
        status="pending",
    )
    db.add(res)
    db.commit()
    db.refresh(res)

    recipients = _get_hr_pm_emails(db)
    employee_name = f"{current_user.first_name} {current_user.last_name}"
    send_resignation_notification(employee_name, current_user.email, body.reason, recipients)

    return res


@router.get("/status", response_model=ResignationResponse | None)
def get_resignation_status(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return db.query(Resignation).filter(
        Resignation.user_id == current_user.id,
        Resignation.status.in_(["pending", "accepted"]),
    ).first()


@router.post("/withdraw", response_model=ResignationResponse)
def withdraw_resignation(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    res = db.query(Resignation).filter(
        Resignation.user_id == current_user.id,
        Resignation.status == "accepted",
    ).first()
    if not res:
        raise HTTPException(status_code=404, detail="No accepted resignation to withdraw")
    if res.notice_end_date and datetime.now(timezone.utc) >= res.notice_end_date:
        raise HTTPException(status_code=400, detail="Notice period has already ended")

    res.status = "withdrawn"
    res.withdrawn_at = datetime.now(timezone.utc)
    current_user.account_status = "active"
    db.commit()
    db.refresh(res)

    recipients = _get_hr_pm_emails(db)
    employee_name = f"{current_user.first_name} {current_user.last_name}"
    send_resignation_withdrawn(employee_name, current_user.email, recipients)

    return res


# ── HR / Admin endpoints ───────────────────────────────────────────────

@router.get("/admin/list", response_model=list[ResignationAdminView])
def list_resignations(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role not in ("admin", "hr", "director"):
        raise HTTPException(status_code=403, detail="Not authorized")

    rows = db.query(Resignation).filter(Resignation.status.in_(["pending", "accepted"])).all()
    result = []
    for r in rows:
        result.append(ResignationAdminView(
            **r.__dict__,
            employee_name=f"{r.user.first_name} {r.user.last_name}",
            employee_email=r.user.email,
        ))
    return result


@router.post("/admin/{resignation_id}/accept", response_model=ResignationResponse)
def accept_resignation(
    resignation_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role not in ("admin", "hr", "director"):
        raise HTTPException(status_code=403, detail="Not authorized")

    res = db.query(Resignation).filter(Resignation.id == resignation_id).first()
    if not res:
        raise HTTPException(status_code=404, detail="Resignation not found")
    if res.status != "pending":
        raise HTTPException(status_code=400, detail="Resignation is not in pending state")

    now = datetime.now(timezone.utc)
    res.status = "accepted"
    res.accepted_at = now
    res.notice_end_date = now + timedelta(days=res.notice_days)

    employee = db.query(User).filter(User.id == res.user_id).first()
    if employee:
        employee.account_status = "notice_period"

    db.commit()
    db.refresh(res)

    if employee:
        employee_name = f"{employee.first_name} {employee.last_name}"
        notice_end_str = res.notice_end_date.strftime("%d %B %Y")
        send_resignation_accepted(employee_name, employee.email, notice_end_str)

    return res
