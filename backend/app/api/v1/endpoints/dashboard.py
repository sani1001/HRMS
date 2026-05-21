from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session, joinedload
from datetime import date
from typing import List, Optional
from app.core.database import get_db
from app.api.dependencies.auth import get_current_user
from app.models.user import User
from app.models.leave import Leave
from app.models.employee_profile import EmployeeProfile
from app.schemas.dashboard import EmployeeOnLeave, EmployeeBirthday

router = APIRouter()


@router.get("/on-leave-today", response_model=List[EmployeeOnLeave])
def on_leave_today(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    today = date.today()
    leaves = (
        db.query(Leave)
        .options(joinedload(Leave.user).joinedload(User.profile))
        .filter(
            Leave.start_date <= today,
            Leave.end_date >= today,
            Leave.status == "approved",
        )
        .all()
    )
    result = []
    for leave in leaves:
        u = leave.user
        p = u.profile
        result.append(EmployeeOnLeave(
            id=u.id,
            first_name=u.first_name,
            last_name=u.last_name,
            department=p.department if p else None,
            designation=p.designation if p else None,
            photo_url=p.photo_url if p else None,
            leave_type=leave.leave_type,
            end_date=leave.end_date,
        ))
    return result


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
    profiles = (
        db.query(EmployeeProfile)
        .options(joinedload(EmployeeProfile.user))
        .filter(
            EmployeeProfile.date_of_birth.isnot(None),
        )
        .all()
    )
    result = []
    for p in profiles:
        dob = p.date_of_birth
        if dob and dob.month == today.month and dob.day == today.day:
            u = p.user
            result.append(EmployeeBirthday(
                id=u.id,
                first_name=u.first_name,
                last_name=u.last_name,
                department=p.department,
                designation=p.designation,
                photo_url=p.photo_url,
                date_of_birth=dob,
            ))
    return result
