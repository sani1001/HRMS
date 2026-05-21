from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.orm import Session
from datetime import date, datetime, timezone, timedelta
from calendar import monthrange
from app.core.database import get_db
from app.api.dependencies.auth import get_current_user
from app.models.user import User
from app.models.attendance import Attendance
from app.schemas.attendance import AttendanceResponse, PunchResponse, PunchInRequest

router = APIRouter()


def _get_or_create_today(user: User, db: Session) -> Attendance:
    today = date.today()
    record = db.query(Attendance).filter(
        Attendance.user_id == user.id,
        Attendance.date == today
    ).first()
    if not record:
        record = Attendance(user_id=user.id, date=today)
        db.add(record)
        db.commit()
        db.refresh(record)
    return record


def _find_open_record(user: User, db: Session) -> Attendance | None:
    """Return the most recent record that has punch_in but no punch_out, within the last 36 hours."""
    cutoff = datetime.now(timezone.utc) - timedelta(hours=36)
    return (
        db.query(Attendance)
        .filter(
            Attendance.user_id == user.id,
            Attendance.punch_in.isnot(None),
            Attendance.punch_out.is_(None),
            Attendance.punch_in >= cutoff,
        )
        .order_by(Attendance.punch_in.desc())
        .first()
    )


@router.post("/punch-in", response_model=PunchResponse)
def punch_in(
    request: Request,
    body: PunchInRequest = PunchInRequest(),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    # Block punch-in if there's still an open record from the last 36 hours
    open_record = _find_open_record(current_user, db)
    if open_record:
        raise HTTPException(status_code=400, detail="You still have an open shift — please punch out first")

    record = _get_or_create_today(current_user, db)
    if record.punch_in:
        raise HTTPException(status_code=400, detail="Already punched in today")

    now = datetime.now(timezone.utc)
    record.punch_in = now
    forwarded_for = request.headers.get("X-Forwarded-For")
    server_ip = forwarded_for.split(",")[0].strip() if forwarded_for else (request.client.host if request.client else None)
    record.ip_address = body.ip_address or server_ip
    record.location = body.location
    db.commit()
    db.refresh(record)
    return PunchResponse(message="Punched in successfully", time=now, record=record)


@router.post("/punch-out", response_model=PunchResponse)
def punch_out(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    # First look for any open record in the last 36 hours (handles cross-midnight)
    record = _find_open_record(current_user, db)
    if not record:
        raise HTTPException(status_code=400, detail="You haven't punched in yet")
    now = datetime.now(timezone.utc)
    record.punch_out = now
    db.commit()
    db.refresh(record)
    return PunchResponse(message="Punched out successfully", time=now, record=record)


@router.get("/today", response_model=AttendanceResponse)
def get_today(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    record = _get_or_create_today(current_user, db)
    return record


@router.get("/week", response_model=list[AttendanceResponse])
def get_week(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    today = date.today()
    # Monday of current week
    monday = today - timedelta(days=today.weekday())
    sunday = monday + timedelta(days=6)
    records = (
        db.query(Attendance)
        .filter(
            Attendance.user_id == current_user.id,
            Attendance.date >= monday,
            Attendance.date <= sunday,
        )
        .order_by(Attendance.date)
        .all()
    )
    return records


@router.get("/monthly-summary")
def get_monthly_summary(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    today = date.today()
    first_day = today.replace(day=1)

    records = (
        db.query(Attendance)
        .filter(
            Attendance.user_id == current_user.id,
            Attendance.date >= first_day,
            Attendance.date <= today,
        )
        .all()
    )

    # Count only weekdays elapsed so far this month (including today)
    working_days_elapsed = sum(
        1 for d in range(1, today.day + 1)
        if date(today.year, today.month, d).weekday() < 5
    )

    days_present = sum(1 for r in records if r.punch_in is not None)
    absent_days = max(0, working_days_elapsed - days_present)

    worked_hours = [r.punch_out and (r.punch_out - r.punch_in).total_seconds() / 3600 for r in records if r.punch_in]
    worked_hours_clean = [h for h in worked_hours if h]
    avg_hours = round(sum(worked_hours_clean) / len(worked_hours_clean), 2) if worked_hours_clean else 0.0

    return {
        "working_days_elapsed": working_days_elapsed,
        "days_present": days_present,
        "absent_days": absent_days,
        "avg_hours": avg_hours,
    }


@router.get("/history", response_model=list[AttendanceResponse])
def get_history(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return (
        db.query(Attendance)
        .filter(Attendance.user_id == current_user.id)
        .order_by(Attendance.date.desc())
        .limit(60)
        .all()
    )


@router.get("/date/{date_str}", response_model=AttendanceResponse | None)
def get_by_date(
    date_str: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        target = date.fromisoformat(date_str)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid date format. Use YYYY-MM-DD")
    return db.query(Attendance).filter(
        Attendance.user_id == current_user.id,
        Attendance.date == target,
    ).first()
