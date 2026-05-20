from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from datetime import date, datetime, timezone
from app.core.database import get_db
from app.api.dependencies.auth import get_current_user
from app.models.user import User
from app.models.attendance import Attendance
from app.schemas.attendance import AttendanceResponse, PunchResponse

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


@router.post("/punch-in", response_model=PunchResponse)
def punch_in(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    record = _get_or_create_today(current_user, db)
    if record.punch_in:
        raise HTTPException(status_code=400, detail="Already punched in today")
    now = datetime.now(timezone.utc)
    record.punch_in = now
    db.commit()
    db.refresh(record)
    return PunchResponse(message="Punched in successfully", time=now, record=record)


@router.post("/punch-out", response_model=PunchResponse)
def punch_out(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    record = _get_or_create_today(current_user, db)
    if not record.punch_in:
        raise HTTPException(status_code=400, detail="You haven't punched in today")
    if record.punch_out:
        raise HTTPException(status_code=400, detail="Already punched out today")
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
