from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from datetime import date
from typing import List, Optional

from app.core.database import get_db
from app.api.dependencies.auth import get_current_user
from app.models.user import User
from app.models.attendance import Attendance
from app.models.leave import Leave
from app.schemas.dashboard import EmployeeOnLeave, EmployeeBirthday
from app.services import dashboard_service

router = APIRouter()


@router.get("/on-leave-today", response_model=List[EmployeeOnLeave])
def on_leave_today(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return dashboard_service.on_leave_today(db)


@router.get("/birthdays-today", response_model=List[EmployeeBirthday])
def birthdays_today(
    local_date: Optional[str] = Query(None, description="Client's local date (YYYY-MM-DD)"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        today = date.fromisoformat(local_date) if local_date else date.today()
    except ValueError:
        today = date.today()
    return dashboard_service.birthdays_today(today, db)


@router.get("/my-stats")
def my_stats(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    year = date.today().year
    records = db.query(Attendance).filter(
        Attendance.user_id == current_user.id,
        Attendance.date >= date(year, 1, 1),
        Attendance.date <= date(year, 12, 31),
    ).all()
    present = sum(1 for r in records if r.hr_status == "present" or (
        r.hr_status is None and r.punch_in is not None and r.punch_out is not None and
        (r.punch_out - r.punch_in).total_seconds() / 3600 >= 8
    ))
    leaves_taken = db.query(Leave).filter(
        Leave.user_id == current_user.id,
        Leave.status == "approved",
        Leave.start_date >= date(year, 1, 1),
        Leave.start_date <= date(year, 12, 31),
    ).count()
    return {"present": present, "leaves_taken": leaves_taken}
