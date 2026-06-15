"""
Resignation Service — submit, status, withdraw, accept.
"""

from datetime import datetime, timezone, timedelta

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.user import User
from app.models.resignation import Resignation


def _get_hr_pm_emails(db: Session) -> list[str]:
    recipients = db.query(User).filter(
        User.role.in_(["hr", "project_manager"]), User.is_active == True,  # noqa: E712
    ).all()
    return [u.email for u in recipients]


def _get_owner_emails(db: Session) -> list[str]:
    owners = db.query(User).filter(
        User.role == "product_owner", User.is_active == True,  # noqa: E712
    ).all()
    return [u.email for u in owners]


def submit_resignation(user: User, reason: str, notice_days: int, db: Session) -> Resignation:
    from app.utils.email import send_resignation_notification
    existing = db.query(Resignation).filter(
        Resignation.user_id == user.id,
        Resignation.status.in_(["pending", "accepted"]),
    ).first()
    if existing:
        raise HTTPException(status_code=400, detail="You already have an active resignation")
    res = Resignation(user_id=user.id, reason=reason, notice_days=notice_days, status="pending")
    db.add(res)
    db.commit()
    db.refresh(res)
    # HR resignations go to Product Owner only — not visible to other HR users
    if user.role in ("hr", "it_manager", "project_manager"):
        recipients = _get_owner_emails(db)
    else:
        recipients = _get_hr_pm_emails(db)
    send_resignation_notification(
        f"{user.first_name} {user.last_name}", user.email, reason, recipients
    )
    return res


def get_resignation_status(user_id: int, db: Session) -> Resignation | None:
    return db.query(Resignation).filter(
        Resignation.user_id == user_id,
        Resignation.status.in_(["pending", "accepted"]),
    ).first()


def withdraw_resignation(user: User, db: Session) -> Resignation:
    from app.utils.email import send_resignation_withdrawn
    res = db.query(Resignation).filter(
        Resignation.user_id == user.id, Resignation.status == "accepted",
    ).first()
    if not res:
        raise HTTPException(status_code=404, detail="No accepted resignation to withdraw")
    if res.notice_end_date and datetime.now(timezone.utc) >= res.notice_end_date:
        raise HTTPException(status_code=400, detail="Notice period has already ended")
    res.status = "withdrawn"
    res.withdrawn_at = datetime.now(timezone.utc)
    user.account_status = "active"
    db.commit()
    db.refresh(res)
    recipients = _get_hr_pm_emails(db)
    send_resignation_withdrawn(f"{user.first_name} {user.last_name}", user.email, recipients)
    return res


def list_admin_resignations(db: Session) -> list:
    rows = db.query(Resignation).filter(Resignation.status.in_(["pending", "accepted"])).all()
    return rows


def accept_resignation(resignation_id: int, db: Session) -> Resignation:
    from app.utils.email import send_resignation_accepted
    from app.services.notification_service import push as push_notif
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
        push_notif(
            db, employee.id,
            title="Resignation Accepted",
            body=f"Your resignation has been accepted. Your notice period ends on {res.notice_end_date.strftime('%d %B %Y')}.",
            notif_type="resignation",
            related_id=res.id,
        )
    db.commit()
    db.refresh(res)
    if employee:
        send_resignation_accepted(
            f"{employee.first_name} {employee.last_name}",
            employee.email,
            res.notice_end_date.strftime("%d %B %Y"),
        )
    return res
