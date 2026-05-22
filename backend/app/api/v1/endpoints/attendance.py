from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.orm import Session
from datetime import date, datetime, timezone, timedelta
from app.core.database import get_db
from app.api.dependencies.auth import get_current_user
from app.models.user import User
from app.models.attendance import Attendance
from app.schemas.attendance import AttendanceResponse, PunchResponse, PunchInRequest
from app.utils.email import send_missed_punchout_alert

router = APIRouter()

# 10:30 AM IST = 05:00 AM UTC
_AUTO_CLOSE_HOUR_UTC = 5
_AUTO_CLOSE_MINUTE_UTC = 0
_IST = timezone(timedelta(hours=5, minutes=30))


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
    """Return the most recent open record (punch_in set, punch_out missing)."""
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


def _auto_close_expired_shifts(user: User, db: Session) -> list[Attendance]:
    """
    Auto-close any open shift whose deadline has passed.
    Deadline = 10:30 AM IST (05:00 UTC) on the calendar day after punch_in date.
    Returns all records that were auto-closed in this call.
    """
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
        punch_in_utc = record.punch_in
        if punch_in_utc.tzinfo is None:
            punch_in_utc = punch_in_utc.replace(tzinfo=timezone.utc)
        punch_in_ist_date = punch_in_utc.astimezone(_IST).date()
        next_day = punch_in_ist_date + timedelta(days=1)
        auto_close_utc = datetime(
            next_day.year, next_day.month, next_day.day,
            _AUTO_CLOSE_HOUR_UTC, _AUTO_CLOSE_MINUTE_UTC, 0,
            tzinfo=timezone.utc,
        )
        if now_utc >= auto_close_utc:
            record.punch_out = auto_close_utc
            record.notes = "auto_closed"
            auto_closed.append(record)
    if auto_closed:
        db.commit()
        for r in auto_closed:
            db.refresh(r)
    return auto_closed


def _get_hr_emails(db: Session) -> list[str]:
    return [
        u.email for u in db.query(User).filter(
            User.role == "hr", User.is_active == True
        ).all()
    ]


@router.post("/punch-in", response_model=PunchResponse)
def punch_in(
    request: Request,
    body: PunchInRequest = PunchInRequest(),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    # Step 1: Auto-close any expired open shifts and alert HR
    auto_closed = _auto_close_expired_shifts(current_user, db)
    if auto_closed:
        hr_emails = _get_hr_emails(db)
        employee_name = f"{current_user.first_name} {current_user.last_name}"
        for r in auto_closed:
            pi_utc = r.punch_in
            if pi_utc.tzinfo is None:
                pi_utc = pi_utc.replace(tzinfo=timezone.utc)
            po_utc = r.punch_out
            if po_utc.tzinfo is None:
                po_utc = po_utc.replace(tzinfo=timezone.utc)
            punch_in_ist = pi_utc.astimezone(_IST).strftime("%d %b %Y %I:%M %p IST")
            auto_close_ist = po_utc.astimezone(_IST).strftime("%d %b %Y %I:%M %p IST")
            raw_hours = (po_utc - pi_utc).total_seconds() / 3600
            send_missed_punchout_alert(
                employee_name, current_user.email,
                punch_in_ist, auto_close_ist, raw_hours, hr_emails,
            )

    # Step 2: Check for remaining open records (not yet past auto-close deadline)
    open_record = _find_open_record(current_user, db)
    if open_record:
        punch_in_utc = open_record.punch_in
        if punch_in_utc.tzinfo is None:
            punch_in_utc = punch_in_utc.replace(tzinfo=timezone.utc)
        punch_in_ist_date = punch_in_utc.astimezone(_IST).date()
        today_ist = datetime.now(_IST).date()
        if punch_in_ist_date < today_ist:
            # Previous calendar day, but 10:30 AM cutoff hasn't arrived yet
            raise HTTPException(
                status_code=400,
                detail="Your previous shift is still open. It will auto-close at 10:30 AM. Please wait or punch out manually.",
            )
        raise HTTPException(status_code=400, detail="Already punched in today")

    # Step 3: Create/fetch today's record and set punch_in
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
    working_days_elapsed = sum(
        1 for d in range(1, today.day + 1)
        if date(today.year, today.month, d).weekday() < 5
    )
    days_present = sum(1 for r in records if r.punch_in is not None)
    absent_days = max(0, working_days_elapsed - days_present)
    worked_hours = [
        (r.punch_out - r.punch_in).total_seconds() / 3600
        for r in records
        if r.punch_in and r.punch_out
    ]
    avg_hours = round(sum(worked_hours) / len(worked_hours), 2) if worked_hours else 0.0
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
