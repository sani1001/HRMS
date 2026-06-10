from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List, Optional

from app.core.database import get_db
from app.api.dependencies.auth import get_current_user
from app.models.user import User
from app.schemas.salary import SalarySlipCreate, SalarySlipResponse, SalarySlipMeta
from app.services import salary_service

router = APIRouter()


def _require_admin_or_hr(current_user: User = Depends(get_current_user)) -> User:
    if current_user.role not in ("admin", "hr", "director"):
        raise HTTPException(status_code=403, detail="Access denied")
    return current_user


@router.get("/fy-summary")
def get_fy_summary(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return salary_service.get_fy_summary(current_user.id, db)


@router.get("/my-slips/latest", response_model=Optional[SalarySlipResponse])
def get_latest_slip(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return salary_service.get_latest_slip(current_user.id, db)


@router.get("/my-slips", response_model=List[SalarySlipMeta])
def list_my_slips(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return salary_service.list_my_slips(current_user.id, db)


@router.get("/my-slips/{year}/{month}", response_model=SalarySlipResponse)
def get_my_slip(
    year: int,
    month: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return salary_service.get_slip_by_month(current_user.id, year, month, db)


@router.post("/slips", response_model=SalarySlipResponse)
def create_slip(
    data: SalarySlipCreate,
    current_user: User = Depends(_require_admin_or_hr),
    db: Session = Depends(get_db),
):
    return salary_service.create_slip(data.model_dump(), db)


@router.put("/slips/{slip_id}", response_model=SalarySlipResponse)
def update_slip(
    slip_id: int,
    data: SalarySlipCreate,
    current_user: User = Depends(_require_admin_or_hr),
    db: Session = Depends(get_db),
):
    return salary_service.update_slip(slip_id, data.model_dump(), db)


@router.get("/form16")
def list_my_form16(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    from app.models.form16 import Form16
    rows = (
        db.query(Form16)
        .filter(Form16.user_id == current_user.id, Form16.is_published == True)  # noqa: E712
        .order_by(Form16.fy_year.desc())
        .all()
    )
    return [
        {
            "id": r.id,
            "fy_year": r.fy_year,
            "file_url": r.file_url,
            "original_filename": r.original_filename,
            "uploaded_at": r.uploaded_at.isoformat() if r.uploaded_at else None,
        }
        for r in rows
    ]
