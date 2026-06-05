"""
Dashboard Service — on-leave today, birthdays.
"""

from datetime import date
from typing import Optional

from sqlalchemy.orm import Session, joinedload

from app.models.leave import Leave
from app.models.user import User
from app.models.employee_profile import EmployeeProfile
from app.schemas.dashboard import EmployeeOnLeave, EmployeeBirthday


def on_leave_today(db: Session) -> list[EmployeeOnLeave]:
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


def birthdays_today(today: date, db: Session) -> list[EmployeeBirthday]:
    profiles = (
        db.query(EmployeeProfile)
        .options(joinedload(EmployeeProfile.user))
        .filter(EmployeeProfile.date_of_birth.isnot(None))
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
