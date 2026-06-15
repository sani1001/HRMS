from datetime import datetime, timezone, timedelta

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.api.dependencies.auth import get_current_user
from app.models.user import User
from app.schemas.attendance import AttendanceResponse, PunchInRequest, PunchResponse
from app.services import attendance_service

router = APIRouter()

_IST = timezone(timedelta(hours=5, minutes=30))


@router.get("/today", response_model=AttendanceResponse | None)
def get_today(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return attendance_service.get_today(current_user, db)


@router.post("/punch-in", response_model=PunchResponse)
def punch_in(
    body: PunchInRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    record = attendance_service.punch_in(
        current_user, db,
        ip_address=body.ip_address,
        location=body.location,
        work_mode=body.work_mode,
    )
    return PunchResponse(
        message="Punched in successfully",
        time=datetime.now(_IST),
        record=record,
    )


@router.post("/punch-out", response_model=PunchResponse)
def punch_out(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    record = attendance_service.punch_out(current_user, db)
    return PunchResponse(
        message="Punched out successfully",
        time=datetime.now(_IST),
        record=record,
    )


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
