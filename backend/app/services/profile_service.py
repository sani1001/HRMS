"""
Profile Service — get, update employee profiles.
"""

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.user import User
from app.models.employee_profile import EmployeeProfile
from app.core.permissions import SENSITIVE_FIELD_EDIT_ROLES, HR_FIELD_EDIT_ROLES


def get_or_create_profile(user: User, db: Session) -> EmployeeProfile:
    profile = db.query(EmployeeProfile).filter(EmployeeProfile.user_id == user.id).first()
    if not profile:
        profile = EmployeeProfile(user_id=user.id)
        db.add(profile)
        db.commit()
        db.refresh(profile)
    return profile


def update_profile(user: User, data: dict, db: Session) -> EmployeeProfile:
    for name_field in ("first_name", "last_name"):
        if name_field in data:
            value = data.pop(name_field)
            if value:
                setattr(user, name_field, value)
    profile = get_or_create_profile(user, db)
    if "gender" in data and profile.gender and data["gender"] != profile.gender and user.role not in SENSITIVE_FIELD_EDIT_ROLES:
        raise HTTPException(status_code=403, detail="Gender is locked once set. Contact an admin to update it.")
    if "designation" in data and data["designation"] != profile.designation and user.role not in SENSITIVE_FIELD_EDIT_ROLES:
        raise HTTPException(status_code=403, detail="Designation can only be set by an admin or product owner.")
    if "department" in data and data["department"] != profile.department and user.role not in HR_FIELD_EDIT_ROLES:
        raise HTTPException(status_code=403, detail="Department can only be set by HR or a product owner.")
    if "date_of_joining" in data and user.role not in HR_FIELD_EDIT_ROLES:
        raise HTTPException(status_code=403, detail="Date of joining can only be set by HR or a product owner.")
    if "work_location" in data and data["work_location"] != profile.work_location and user.role not in HR_FIELD_EDIT_ROLES:
        raise HTTPException(status_code=403, detail="Work location can only be set by HR or a product owner.")

    final_emergency_name = data.get("emergency_contact_name", profile.emergency_contact_name)
    final_emergency_phone = data.get("emergency_contact_phone", profile.emergency_contact_phone)
    if not (final_emergency_name and final_emergency_name.strip()):
        raise HTTPException(status_code=400, detail="Emergency contact person's name is required.")
    if not (final_emergency_phone and final_emergency_phone.strip()):
        raise HTTPException(status_code=400, detail="Emergency contact phone number is required.")

    for field, value in data.items():
        setattr(profile, field, value)
    db.commit()
    db.refresh(profile)
    return profile


def list_employees_basic(current_user_id: int, db: Session) -> list:
    users = db.query(User).filter(
        User.is_active == True,  # noqa: E712
        User.is_system == False,  # noqa: E712
        User.id != current_user_id,
    ).order_by(User.first_name).all()
    return [
        {
            "id": u.id,
            "name": f"{u.first_name} {u.last_name}",
            "role": u.role,
            "designation": u.profile.designation if u.profile else None,
            "department": u.profile.department if u.profile else None,
        }
        for u in users
    ]
