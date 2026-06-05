"""
Attendance Service — punch in/out, auto-close, history.
"""

from datetime import date, datetime, timezone, timedelta

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.attendance import Attendance
from app.models.user import User

_IST = timezone(timedelta(hours=5, minutes=30))

LUNCH_THRESHOLD_SECONDS = 5 * 3600   # 5 hours
LUNCH_DEDUCTION_SECONDS = 30 * 60    # 30 minutes


def _apply_lunch_deduction(session_seconds: int) -> int:
    """Deduct 30 min if session exceeds 5 hours."""
    if session_seconds > LUNCH_THRESHOLD_SECONDS:
        return max(0, session_seconds - LUNCH_DEDUCTION_SECONDS)
    return session_seconds


def ist_today() -> date:
    return datetime.now(_IST).date()


def next_auto_close_utc(punch_in_utc: datetime) -> datetime:
    if punch_in_utc.tzinfo is None:
        punch_in_utc = punch_in_utc.replace(tzinfo=timezone.utc)
    punch_in_ist = punch_in_utc.astimezone(_IST)
    candidate_date = punch_in_ist.date() + timedelta(days=1)
    candidate = datetime(
        candidate_date.year, candidate_date.month, candidate_date.day,
        10, 30, tzinfo=_IST,
    )
    return candidate.astimezone(timezone.utc)


def get_or_create_today(user: User, db: Session) -> Attendance:
    today = ist_today()
    record = db.query(Attendance).filter(
        Attendance.user_id == user.id, Attendance.date == today,
    ).first()
    if not record:
        record = Attendance(user_id=user.id, date=today, total_worked_seconds=0)
        db.add(record)
        db.commit()
        db.refresh(record)
    return record


def find_open_record(user: User, db: Session) -> Attendance | None:
    return (
        db.query(Attendance)
        .filter(
            Attendance.user_id == user.id,
            Attendance.punch_in.isnot(None),
            Attendance.punch_out.is_(None),
        )
        .order_by(Attendance.punch_in.desc())
        .first()
    )


def auto_close_expired_shifts(user: User, db: Session) -> list[Attendance]:
    now_utc = datetime.now(timezone.utc)
    open_records = (
        db.query(Attendance)
        .filter(
            Attendance.user_id == user.id,
            Attendance.punch_in.isnot(None),
            Attendance.punch_out.is_(None),
        )
        .all()
    )
    auto_closed = []
    for record in open_records:
        pi_utc = record.punch_in
        if pi_utc.tzinfo is None:
            pi_utc = pi_utc.replace(tzinfo=timezone.utc)
        auto_close_utc = next_auto_close_utc(pi_utc)
        if now_utc >= auto_close_utc:
            session_seconds = _apply_lunch_deduction(int((auto_close_utc - pi_utc).total_seconds()))
            record.total_worked_seconds = (record.total_worked_seconds or 0) + session_seconds
            record.punch_out = auto_close_utc
            record.notes = "auto_closed"
            auto_closed.append(record)
    if auto_closed:
        db.commit()
        for r in auto_closed:
            db.refresh(r)
    return auto_closed


def punch_in(user: User, ip_address: str | None, location: str | None, db: Session) -> Attendance:
    auto_closed = auto_close_expired_shifts(user, db)
    if auto_closed:
        hr_emails = [
            u.email for u in db.query(User).filter(
                User.role == "hr", User.is_active == True  # noqa: E712
            ).all()
        ]
        from app.utils.email import send_missed_punchout_alert
        employee_name = f"{user.first_name} {user.last_name}"
        for r in auto_closed:
            pi_utc = r.punch_in if r.punch_in.tzinfo else r.punch_in.replace(tzinfo=timezone.utc)
            po_utc = r.punch_out if r.punch_out.tzinfo else r.punch_out.replace(tzinfo=timezone.utc)
            punch_in_ist = pi_utc.astimezone(_IST).strftime("%d %b %Y %I:%M %p IST")
            auto_close_ist = po_utc.astimezone(_IST).strftime("%d %b %Y %I:%M %p IST")
            raw_hours = (po_utc - pi_utc).total_seconds() / 3600
            send_missed_punchout_alert(
                employee_name, user.email, punch_in_ist, auto_close_ist, raw_hours, hr_emails,
            )

    open_record = find_open_record(user, db)
    if open_record:
        pi_utc = open_record.punch_in
        if pi_utc.tzinfo is None:
            pi_utc = pi_utc.replace(tzinfo=timezone.utc)
        punch_in_ist_date = pi_utc.astimezone(_IST).date()
        today_ist = ist_today()
        if punch_in_ist_date < today_ist:
            raise HTTPException(
                status_code=400,
                detail="You forgot to punch out yesterday. Either punch out now to close that shift, or wait — it will auto-close at 10:30 AM IST.",
            )
        raise HTTPException(status_code=400, detail="Already punched in today")

    record = get_or_create_today(user, db)
    if record.punch_in is not None and record.punch_out is None:
        raise HTTPException(status_code=400, detail="Already punched in today")

    now = datetime.now(timezone.utc)
    record.punch_in = now
    record.punch_out = None
    record.ip_address = ip_address
    record.location = location
    db.commit()
    db.refresh(record)
    return record


def punch_out(user: User, db: Session) -> Attendance:
    record = find_open_record(user, db)
    if not record:
        raise HTTPException(status_code=400, detail="You haven't punched in yet")
    now = datetime.now(timezone.utc)
    pi_utc = record.punch_in
    if pi_utc.tzinfo is None:
        pi_utc = pi_utc.replace(tzinfo=timezone.utc)
    session_seconds = _apply_lunch_deduction(int((now - pi_utc).total_seconds()))
    record.total_worked_seconds = (record.total_worked_seconds or 0) + session_seconds
    record.punch_out = now
    db.commit()
    db.refresh(record)
    return record


def get_today(user: User, db: Session) -> Attendance:
    return get_or_create_today(user, db)


def get_week(user: User, db: Session) -> list[Attendance]:
    today = ist_today()
    monday = today - timedelta(days=today.weekday())
    sunday = monday + timedelta(days=6)
    return (
        db.query(Attendance)
        .filter(
            Attendance.user_id == user.id,
            Attendance.date >= monday,
            Attendance.date <= sunday,
        )
        .order_by(Attendance.date)
        .all()
    )


def get_monthly_summary(user: User, db: Session) -> dict:
    today = ist_today()
    first_day = today.replace(day=1)
    records = (
        db.query(Attendance)
        .filter(
            Attendance.user_id == user.id,
            Attendance.date >= first_day,
            Attendance.date <= today,
        )
        .all()
    )
    working_days_elapsed = sum(
        1 for d in range(1, today.day + 1)
        if date(today.year, today.month, d).weekday() < 5
    )
    days_present = sum(1 for r in records if r.punch_in is not None or (r.total_worked_seconds or 0) > 0)
    absent_days = max(0, working_days_elapsed - days_present)
    worked_hours = [(r.total_worked_seconds or 0) / 3600 for r in records if (r.total_worked_seconds or 0) > 0]
    avg_hours = round(sum(worked_hours) / len(worked_hours), 2) if worked_hours else 0.0
    return {
        "working_days_elapsed": working_days_elapsed,
        "days_present": days_present,
        "absent_days": absent_days,
        "avg_hours": avg_hours,
    }


def get_history(user: User, db: Session) -> list[Attendance]:
    return (
        db.query(Attendance)
        .filter(Attendance.user_id == user.id)
        .order_by(Attendance.date.desc())
        .limit(60)
        .all()
    )


def get_by_date(user: User, date_str: str, db: Session) -> Attendance | None:
    try:
        target = date.fromisoformat(date_str)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid date format. Use YYYY-MM-DD")
    return db.query(Attendance).filter(
        Attendance.user_id == user.id, Attendance.date == target,
    ).first()
