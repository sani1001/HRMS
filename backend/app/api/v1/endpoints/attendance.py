from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Optional

from app.core.database import get_db
from app.api.dependencies.auth import get_current_user
from app.models.user import User
from app.schemas.attendance import AttendanceResponse, PunchResponse
from app.services import attendance_service

router = APIRouter()


class PunchInRequest(BaseModel):
    ip_address: Optional[str] = None
    location: Optional[str] = None


@router.post("/punch-in", response_model=PunchResponse)
def punch_in(
    request: Request,
    body: PunchInRequest = PunchInRequest(),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    forwarded_for = request.headers.get("X-Forwarded-For")
    server_ip = forwarded_for.split(",")[0].strip() if forwarded_for else (request.client.host if request.client else None)
    ip = body.ip_address or server_ip
    record = attendance_service.punch_in(current_user, ip, body.location, db)
    from datetime import datetime, timezone
    return PunchResponse(message="Punched in successfully", time=record.punch_in, record=record)


@router.post("/punch-out", response_model=PunchResponse)
def punch_out(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    record = attendance_service.punch_out(current_user, db)
    return PunchResponse(message="Punched out successfully", time=record.punch_out, record=record)


@router.get("/today", response_model=AttendanceResponse)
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
