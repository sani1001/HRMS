from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.api.dependencies.auth import get_current_user
from app.models.user import User
from app.models.employee_profile import EmployeeProfile
from app.schemas.profile import ProfileUpdate, ProfileResponse

router = APIRouter()


def _get_or_create_profile(user: User, db: Session) -> EmployeeProfile:
    profile = db.query(EmployeeProfile).filter(EmployeeProfile.user_id == user.id).first()
    if not profile:
        profile = EmployeeProfile(user_id=user.id)
        db.add(profile)
        db.commit()
        db.refresh(profile)
    return profile


@router.get("/employees")
def list_employees_basic(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """All active non-system users — used for the manager dropdown in profile edit."""
    users = db.query(User).filter(
        User.is_active == True,  # noqa: E712
        User.is_system == False,  # noqa: E712
        User.id != current_user.id,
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


@router.get("/me", response_model=ProfileResponse)
def get_my_profile(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return _get_or_create_profile(current_user, db)


@router.put("/me", response_model=ProfileResponse)
def update_my_profile(
    payload: ProfileUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    data = payload.model_dump(exclude_unset=True)

    # first_name / last_name live on the User row, not EmployeeProfile
    for name_field in ("first_name", "last_name"):
        if name_field in data:
            value = data.pop(name_field)
            if value:
                setattr(current_user, name_field, value)

    profile = _get_or_create_profile(current_user, db)
    for field, value in data.items():
        setattr(profile, field, value)

    db.commit()
    db.refresh(profile)
    return profile
