from datetime import date, datetime, timezone, timedelta
from sqlalchemy.orm import Session
from fastapi import HTTPException
from app.models.attendance import Attendance
from app.models.user import User

_IST = timezone(timedelta(hours=5, minutes=30))

# Punching in from the office network (VPN/public IP) is auto-detected and
# overrides whatever work_mode the client sent — it isn't a self-declared toggle.
_OFFICE_IP = "122.176.66.248"
_OFFICE_LOCATION = "Sector V, Bidhannagar, West Bengal"


def ist_now() -> datetime:
    return datetime.now(_IST)


def ist_today() -> date:
    return ist_now().date()


def get_today(user: User, db: Session) -> Attendance | None:
    return db.query(Attendance).filter(
        Attendance.user_id == user.id,
        Attendance.date == ist_today(),
    ).first()


def punch_in(
    user: User,
    db: Session,
    ip_address: str | None = None,
    location: str | None = None,
    work_mode: str = 'wfh',
) -> Attendance:
    today = ist_today()
    now = ist_now()

    if ip_address == _OFFICE_IP:
        work_mode = 'wfo'
        location = _OFFICE_LOCATION
    else:
        work_mode = 'wfh'

    record = db.query(Attendance).filter(
        Attendance.user_id == user.id,
        Attendance.date == today,
    ).first()

    if record:
        if record.punch_in and not record.punch_out:
            raise HTTPException(status_code=400, detail="Already punched in for today")
        if record.punch_in and record.punch_out:
            raise HTTPException(status_code=400, detail="Attendance already completed for today")
        record.punch_in = now
        record.ip_address = ip_address
        record.location = location
        record.work_mode = work_mode
        record.notes = None
    else:
        record = Attendance(
            user_id=user.id,
            date=today,
            punch_in=now,
            ip_address=ip_address,
            location=location,
            work_mode=work_mode,
        )
        db.add(record)

    db.commit()
    db.refresh(record)

    if today.weekday() >= 5:   # Saturday=5, Sunday=6
        _raise_weekend_comp_off_request(user, today, db)

    return record


def _raise_weekend_comp_off_request(user: User, worked_date: date, db: Session) -> None:
    from app.services.leave_service import request_comp_off
    from app.core.email import send_email, comp_off_request_email_html

    _, created = request_comp_off(user, worked_date, db)
    if not created:
        return   # request already exists for this date — don't re-notify

    employee_name = f"{user.first_name} {user.last_name}"
    hr_users = db.query(User).filter(
        User.role.in_(("hr", "product_owner")), User.is_active == True,  # noqa: E712
    ).all()
    html = comp_off_request_email_html(employee_name, worked_date.isoformat())
    for hr in hr_users:
        send_email(hr.email, f"Comp Off Request — {employee_name}", html)

    from app.services.notification_service import push as push_notif
    for hr in hr_users:
        push_notif(
            db, hr.id,
            title="Comp Off Request",
            body=f"{employee_name} punched in on {worked_date.isoformat()} (weekend) — a Comp Off request needs approval.",
            notif_type="comp_off",
        )
    db.commit()


def punch_out(user: User, db: Session) -> Attendance:
    today = ist_today()
    now = ist_now()

    record = db.query(Attendance).filter(
        Attendance.user_id == user.id,
        Attendance.date == today,
    ).first()

    if not record or not record.punch_in:
        raise HTTPException(status_code=400, detail="You haven't punched in yet today")
    if record.punch_out:
        raise HTTPException(status_code=400, detail="Already punched out for today")

    record.punch_out = now
    db.commit()
    db.refresh(record)
    return record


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
    from app.schemas.attendance import AttendanceResponse
    statuses = [AttendanceResponse.model_validate(r).status for r in records]
    # A self-punched day (present/partial/still in progress today) counts as
    # present even if HR never explicitly marked it — HR override still wins
    # via AttendanceResponse.status, but absence of HR action shouldn't hide
    # a real punch-in.
    days_present = sum(1 for s in statuses if s in ('present', 'partial', 'in_progress'))
    days_absent = sum(1 for s in statuses if s == 'absent')
    not_marked = max(0, working_days_elapsed - days_present - days_absent)
    return {
        "working_days_elapsed": working_days_elapsed,
        "days_present": days_present,
        "absent_days": days_absent,
        "not_marked": not_marked,
    }


def get_history(user: User, db: Session) -> list[Attendance]:
    return (
        db.query(Attendance)
        .filter(Attendance.user_id == user.id)
        .order_by(Attendance.date.desc())
        .limit(90)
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
