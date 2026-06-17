from datetime import datetime, timezone, timedelta

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.api.dependencies.auth import get_current_user
from app.models.user import User
from app.models.attendance import Attendance
from app.models.attendance_comment import AttendanceComment
from app.schemas.attendance import AttendanceResponse, PunchInRequest, PunchResponse
from app.services import attendance_service

router = APIRouter()


class AttendanceCommentRequest(BaseModel):
    comment: str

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


def _get_comment_dict(c: AttendanceComment) -> dict:
    return {
        "id": c.id,
        "attendance_id": c.attendance_id,
        "user_id": c.user_id,
        "comment": c.comment,
        "created_at": c.created_at.isoformat(),
        "author_name": f"{c.user.first_name} {c.user.last_name}",
    }


@router.get("/{attendance_id}/comments")
def get_comments(
    attendance_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    att = db.query(Attendance).filter(Attendance.id == attendance_id).first()
    if not att:
        raise HTTPException(status_code=404, detail="Attendance record not found")
    if att.user_id != current_user.id and current_user.role not in ("hr", "product_owner", "admin"):
        raise HTTPException(status_code=403, detail="Not authorized")
    comments = (
        db.query(AttendanceComment)
        .filter(AttendanceComment.attendance_id == attendance_id)
        .order_by(AttendanceComment.created_at)
        .all()
    )
    return [_get_comment_dict(c) for c in comments]


@router.post("/{attendance_id}/comments")
def add_comment(
    attendance_id: int,
    body: AttendanceCommentRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not body.comment.strip():
        raise HTTPException(status_code=422, detail="Comment cannot be empty")
    att = db.query(Attendance).filter(Attendance.id == attendance_id).first()
    if not att:
        raise HTTPException(status_code=404, detail="Attendance record not found")
    if att.user_id != current_user.id and current_user.role not in ("hr", "product_owner", "admin"):
        raise HTTPException(status_code=403, detail="Not authorized")
    c = AttendanceComment(
        attendance_id=attendance_id,
        user_id=current_user.id,
        comment=body.comment.strip(),
    )
    db.add(c)
    db.commit()
    db.refresh(c)
    return _get_comment_dict(c)
