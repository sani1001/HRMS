"""
Resignation Service — PM/HR-initiated resignation workflow.

Regular employees never self-submit. A Project Manager raises a resignation
on behalf of someone in their reporting tree (HR review, then Admin gives
final approval). HR raises a resignation on behalf of a Project Manager
(who cannot self-raise) — that goes straight to Admin, since HR already
vouched for it. Only the final Admin approval starts the notice period.
"""
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.user import User
from app.models.resignation import Resignation

HR_RAISER_ROLES = ("hr", "product_owner")
ACTIVE_STATUSES = ("pending_hr", "pending_admin", "accepted")


def _team_member_ids(pm_user_id: int, db: Session) -> set:
    from app.services.pm_service import find_team_member_ids
    return set(find_team_member_ids(pm_user_id, db))


def _user_brief(u: Optional[User]) -> dict:
    if not u:
        return {"id": None, "name": "Unknown", "email": None, "role": None}
    return {"id": u.id, "name": f"{u.first_name} {u.last_name}", "email": u.email, "role": u.role}


def eligible_targets(raiser: User, db: Session) -> list:
    """Employees `raiser` is allowed to raise a resignation request for."""
    active_user_ids = {
        r.user_id for r in db.query(Resignation).filter(Resignation.status.in_(ACTIVE_STATUSES)).all()
    }
    if raiser.role == "project_manager":
        team_ids = _team_member_ids(raiser.id, db)
        candidates = db.query(User).filter(
            User.id.in_(team_ids), User.role != "project_manager", User.is_active == True,  # noqa: E712
        ).order_by(User.first_name).all()
    elif raiser.role in HR_RAISER_ROLES:
        candidates = db.query(User).filter(
            User.role == "project_manager", User.is_active == True,  # noqa: E712
        ).order_by(User.first_name).all()
    else:
        return []
    return [
        {
            "id": u.id, "name": f"{u.first_name} {u.last_name}", "email": u.email,
            "role": u.role, "has_active_request": u.id in active_user_ids,
        }
        for u in candidates
    ]


def raise_resignation(raiser: User, target_user_id: int, reason: Optional[str], notice_days: int, db: Session) -> Resignation:
    if target_user_id == raiser.id:
        raise HTTPException(status_code=403, detail="You cannot raise a resignation request for yourself.")
    target = db.query(User).filter(User.id == target_user_id).first()
    if not target:
        raise HTTPException(status_code=404, detail="Employee not found")

    if raiser.role == "project_manager":
        if target.role == "project_manager":
            raise HTTPException(status_code=403, detail="A Project Manager's resignation must be raised by HR, not another PM.")
        if target.id not in _team_member_ids(raiser.id, db):
            raise HTTPException(status_code=403, detail="You can only raise a resignation request for employees under you.")
        initial_status = "pending_hr"
    elif raiser.role in HR_RAISER_ROLES:
        if target.role != "project_manager":
            raise HTTPException(status_code=403, detail="HR can raise a resignation request here only for a Project Manager.")
        initial_status = "pending_admin"
    else:
        raise HTTPException(status_code=403, detail="Only a Project Manager or HR can raise a resignation request.")

    existing = db.query(Resignation).filter(
        Resignation.user_id == target.id, Resignation.status.in_(ACTIVE_STATUSES),
    ).first()
    if existing:
        raise HTTPException(status_code=400, detail=f"{target.first_name} already has an active resignation request.")

    r = Resignation(
        user_id=target.id,
        raised_by_id=raiser.id,
        status=initial_status,
        reason=reason,
        notice_days=notice_days or 30,
    )
    db.add(r)
    db.commit()
    db.refresh(r)
    _notify(r, db, event="submitted")
    return r


def _resignation_dict(r: Resignation) -> dict:
    u = r.user
    raiser = r.raised_by
    return {
        "id": r.id,
        "user_id": r.user_id,
        "employee_name": f"{u.first_name} {u.last_name}" if u else "Unknown",
        "employee_email": u.email if u else None,
        "employee_role": u.role if u else None,
        "raised_by_id": r.raised_by_id,
        "raised_by_name": f"{raiser.first_name} {raiser.last_name}" if raiser else "Unknown",
        "raised_by_role": raiser.role if raiser else None,
        "status": r.status,
        "reason": r.reason,
        "notice_days": r.notice_days,
        "submitted_at": r.submitted_at.isoformat() if r.submitted_at else None,
        "hr_approved_at": r.hr_approved_at.isoformat() if r.hr_approved_at else None,
        "accepted_at": r.accepted_at.isoformat() if r.accepted_at else None,
        "notice_end_date": r.notice_end_date.isoformat() if r.notice_end_date else None,
        "account_status": u.account_status if u else None,
    }


def list_all(db: Session) -> list:
    rows = db.query(Resignation).order_by(Resignation.submitted_at.desc()).all()
    return [_resignation_dict(r) for r in rows]


def list_raised_by(raiser_id: int, db: Session) -> list:
    rows = db.query(Resignation).filter(Resignation.raised_by_id == raiser_id).order_by(Resignation.submitted_at.desc()).all()
    return [_resignation_dict(r) for r in rows]


def list_admin_queue(db: Session) -> list:
    rows = db.query(Resignation).filter(Resignation.status == "pending_admin").order_by(Resignation.submitted_at.desc()).all()
    return [_resignation_dict(r) for r in rows]


def hr_approve_resignation(resignation_id: int, db: Session) -> dict:
    r = db.query(Resignation).filter(Resignation.id == resignation_id).first()
    if not r:
        raise HTTPException(status_code=404, detail="Resignation not found")
    if r.status != "pending_hr":
        raise HTTPException(status_code=400, detail=f"This request is not awaiting HR review (current status: {r.status}).")
    r.status = "pending_admin"
    r.hr_approved_at = datetime.now(timezone.utc)
    db.commit()
    _notify(r, db, event="hr_approved")
    return {"status": "pending_admin"}


def hr_reject_resignation(resignation_id: int, db: Session) -> dict:
    r = db.query(Resignation).filter(Resignation.id == resignation_id).first()
    if not r:
        raise HTTPException(status_code=404, detail="Resignation not found")
    if r.status != "pending_hr":
        raise HTTPException(status_code=400, detail=f"This request is not awaiting HR review (current status: {r.status}).")
    r.status = "rejected"
    db.commit()
    _notify(r, db, event="hr_rejected")
    return {"status": "rejected"}


def admin_approve_resignation(resignation_id: int, db: Session) -> dict:
    r = db.query(Resignation).filter(Resignation.id == resignation_id).first()
    if not r:
        raise HTTPException(status_code=404, detail="Resignation not found")
    if r.status != "pending_admin":
        raise HTTPException(status_code=400, detail=f"This request is not awaiting Admin approval (current status: {r.status}).")
    employee = r.user
    now = datetime.now(timezone.utc)
    r.status = "accepted"
    r.accepted_at = now
    r.notice_end_date = now + timedelta(days=r.notice_days)
    if employee:
        employee.account_status = "notice_period"
    db.commit()
    _notify(r, db, event="admin_approved")
    return {"status": "accepted"}


def admin_reject_resignation(resignation_id: int, db: Session) -> dict:
    r = db.query(Resignation).filter(Resignation.id == resignation_id).first()
    if not r:
        raise HTTPException(status_code=404, detail="Resignation not found")
    if r.status != "pending_admin":
        raise HTTPException(status_code=400, detail=f"This request is not awaiting Admin approval (current status: {r.status}).")
    r.status = "rejected"
    db.commit()
    _notify(r, db, event="admin_rejected")
    return {"status": "rejected"}


def _notify(r: Resignation, db: Session, event: str) -> None:
    from app.core.email import send_email, resignation_event_email_html
    from app.services.notification_service import push as push_notif

    target = r.user
    raiser = r.raised_by
    target_name = f"{target.first_name} {target.last_name}" if target else "Unknown"
    raiser_name = f"{raiser.first_name} {raiser.last_name}" if raiser else "Unknown"

    hr_users = db.query(User).filter(User.role.in_(HR_RAISER_ROLES), User.is_active == True).all()  # noqa: E712
    recipients = {u.id: u for u in hr_users}
    if raiser:
        recipients[raiser.id] = raiser
    if r.status == "pending_admin":
        admin_users = db.query(User).filter(User.role == "admin", User.is_active == True).all()  # noqa: E712
        for u in admin_users:
            recipients[u.id] = u

    subject_map = {
        "submitted":      f"Resignation Raised — {target_name}",
        "hr_approved":    f"Resignation Approved by HR — {target_name} (Admin Action Needed)",
        "hr_rejected":    f"Resignation Rejected — {target_name}",
        "admin_approved": f"Resignation Approved — {target_name} (Notice Period Started)",
        "admin_rejected": f"Resignation Rejected — {target_name}",
    }
    body_map = {
        "submitted":      f"{raiser_name} raised a resignation request for {target_name}.",
        "hr_approved":    f"HR approved the resignation request for {target_name}. Awaiting final Admin approval.",
        "hr_rejected":    f"HR rejected the resignation request for {target_name}.",
        "admin_approved": f"The resignation for {target_name} has been approved. Notice period started.",
        "admin_rejected": f"The resignation request for {target_name} was rejected by Admin.",
    }
    subject = subject_map.get(event, f"Resignation Update — {target_name}")
    body = body_map.get(event, "")
    html = resignation_event_email_html(
        target_name, raiser_name, event,
        notice_end_date=r.notice_end_date.strftime("%d %B %Y") if r.notice_end_date else None,
        reason=r.reason,
    )

    for u in recipients.values():
        if u.email:
            send_email(u.email, subject, html)
        push_notif(db, u.id, title=subject, body=body, notif_type="resignation", related_id=r.id)
    db.commit()
