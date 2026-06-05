from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.api.dependencies.auth import get_current_user
from app.models.user import User
from app.schemas.resignation import ResignationSubmit, ResignationResponse, ResignationAdminView
from app.services import resignation_service

router = APIRouter()


@router.post("/submit", response_model=ResignationResponse)
def submit_resignation(
    body: ResignationSubmit,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return resignation_service.submit_resignation(current_user, body.reason, body.notice_days, db)


@router.get("/status", response_model=ResignationResponse | None)
def get_resignation_status(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return resignation_service.get_resignation_status(current_user.id, db)


@router.post("/withdraw", response_model=ResignationResponse)
def withdraw_resignation(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return resignation_service.withdraw_resignation(current_user, db)


@router.get("/admin/list", response_model=list[ResignationAdminView])
def list_resignations(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role not in ("admin", "hr", "director"):
        raise HTTPException(status_code=403, detail="Not authorized")
    rows = resignation_service.list_admin_resignations(db)
    return [
        ResignationAdminView(
            **r.__dict__,
            employee_name=f"{r.user.first_name} {r.user.last_name}",
            employee_email=r.user.email,
        )
        for r in rows
    ]


@router.post("/admin/{resignation_id}/accept", response_model=ResignationResponse)
def accept_resignation(
    resignation_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role not in ("admin", "hr", "director"):
        raise HTTPException(status_code=403, detail="Not authorized")
    return resignation_service.accept_resignation(resignation_id, db)
