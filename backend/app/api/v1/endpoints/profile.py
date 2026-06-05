from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.api.dependencies.auth import get_current_user
from app.models.user import User
from app.schemas.profile import ProfileUpdate, ProfileResponse
from app.services import profile_service

router = APIRouter()


@router.get("/employees")
def list_employees_basic(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return profile_service.list_employees_basic(current_user.id, db)


@router.get("/me", response_model=ProfileResponse)
def get_my_profile(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return profile_service.get_or_create_profile(current_user, db)


@router.put("/me", response_model=ProfileResponse)
def update_my_profile(
    payload: ProfileUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return profile_service.update_profile(current_user, payload.model_dump(exclude_unset=True), db)
