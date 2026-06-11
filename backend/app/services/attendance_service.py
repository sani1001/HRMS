from datetime import date, datetime, timezone, timedelta
from sqlalchemy.orm import Session
from app.models.attendance import Attendance
from app.models.user import User

_IST = timezone(timedelta(hours=5, minutes=30))


def ist_today() -> date:
    return datetime.now(_IST).date()


def get_today(user: User, db: Session) -> Attendance | None:
    return db.query(Attendance).filter(
        Attendance.user_id == user.id,
        Attendance.date == ist_today(),
    ).first()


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
    days_present = sum(1 for r in records if r.hr_status == 'present')
    days_absent = sum(1 for r in records if r.hr_status == 'absent')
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
        from fastapi import HTTPException
        raise HTTPException(status_code=400, detail="Invalid date format. Use YYYY-MM-DD")
    return db.query(Attendance).filter(
        Attendance.user_id == user.id, Attendance.date == target,
    ).first()
