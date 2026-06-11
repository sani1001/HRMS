from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.api.dependencies.auth import get_current_user
from app.models.user import User
from app.schemas.attendance import AttendanceResponse
from app.services import attendance_service

router = APIRouter()


@router.get("/today", response_model=AttendanceResponse | None)
def get_today(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return attendance_service.get_today(current_user, db)


@router.get("/week", response_model=list[AttendanceResponse])
def get_week(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return attendance_service.get_week(current_user, db)


@router.get("/monthly-summary")
def get_monthly_summary(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return attendance_service.get_monthly_summary(current_user, db)


@router.get("/history", response_model=list[AttendanceResponse])
def get_history(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return attendance_service.get_history(current_user, db)


@router.get("/date/{date_str}", response_model=AttendanceResponse | None)
def get_by_date(
    date_str: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return attendance_service.get_by_date(current_user, date_str, db)
