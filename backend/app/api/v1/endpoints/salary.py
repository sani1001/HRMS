from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import or_, and_
from datetime import date
from typing import List, Optional

from app.core.database import get_db
from app.api.dependencies.auth import get_current_user
from app.models.user import User
from app.models.salary_slip import SalarySlip
from app.models.employee_profile import EmployeeProfile
from app.schemas.salary import SalarySlipCreate, SalarySlipResponse, SalarySlipMeta

router = APIRouter()


def _require_admin_or_hr(current_user: User = Depends(get_current_user)) -> User:
    if current_user.role not in ("admin", "hr", "director"):
        raise HTTPException(status_code=403, detail="Access denied")
    return current_user


def _build_response(slip: SalarySlip, db: Session) -> SalarySlipResponse:
    profile = db.query(EmployeeProfile).filter(EmployeeProfile.user_id == slip.user_id).first()
    return SalarySlipResponse.model_validate({
        "id": slip.id,
        "user_id": slip.user_id,
        "month": slip.month,
        "year": slip.year,
        "employee_code": slip.employee_code,
        "pan": slip.pan,
        "aadhar": slip.aadhar,
        "uan": slip.uan,
        "date_of_joining": slip.date_of_joining,
        "basic": slip.basic,
        "hra": slip.hra,
        "food_allowance": slip.food_allowance,
        "lta": slip.lta,
        "conveyance": slip.conveyance,
        "special_allowance": slip.special_allowance,
        "provident_fund": slip.provident_fund,
        "professional_tax": slip.professional_tax,
        "income_tax": slip.income_tax,
        "advance_loan": slip.advance_loan,
        "other_deduction": slip.other_deduction,
        "is_published": slip.is_published,
        "created_at": slip.created_at,
        "pdf_url": getattr(slip, "pdf_url", None),
        "employee_name": f"{slip.user.first_name} {slip.user.last_name}",
        "designation": profile.designation if profile else None,
        "bank_name": profile.bank_name if profile else None,
        "account_number": profile.account_number if profile else None,
        "ifsc_code": profile.ifsc_code if profile else None,
        "branch_name": profile.branch_name if profile else None,
    })


@router.get("/fy-summary")
def get_fy_summary(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    today = date.today()
    fy_start_year = today.year if today.month >= 4 else today.year - 1
    slips = (
        db.query(SalarySlip)
        .filter(
            SalarySlip.user_id == current_user.id,
            SalarySlip.is_published == True,  # noqa: E712
            or_(
                and_(SalarySlip.year == fy_start_year, SalarySlip.month >= 4),
                and_(SalarySlip.year == fy_start_year + 1, SalarySlip.month <= 3),
            ),
            or_(
                SalarySlip.year < today.year,
                and_(SalarySlip.year == today.year, SalarySlip.month < today.month),
            ),
        )
        .all()
    )
    total_gross = sum(
        s.basic + s.hra + s.food_allowance + s.lta + s.conveyance + s.special_allowance
        for s in slips
    )
    return {
        "fy_start_year": fy_start_year,
        "months_count": len(slips),
        "total_gross": total_gross,
        "total_income_tax": sum(s.income_tax for s in slips),
        "total_pf": sum(s.provident_fund for s in slips),
        "total_professional_tax": sum(s.professional_tax for s in slips),
    }


@router.get("/my-slips/latest", response_model=Optional[SalarySlipResponse])
def get_latest_slip(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    today = date.today()
    slip = (
        db.query(SalarySlip)
        .filter(
            SalarySlip.user_id == current_user.id,
            SalarySlip.is_published == True,  # noqa: E712
            or_(
                SalarySlip.year < today.year,
                and_(SalarySlip.year == today.year, SalarySlip.month < today.month),
            ),
        )
        .order_by(SalarySlip.year.desc(), SalarySlip.month.desc())
        .first()
    )
    if not slip:
        return None
    return _build_response(slip, db)


@router.get("/my-slips", response_model=List[SalarySlipMeta])
def list_my_slips(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    today = date.today()
    slips = (
        db.query(SalarySlip)
        .filter(
            SalarySlip.user_id == current_user.id,
            SalarySlip.is_published == True,  # noqa: E712
            or_(
                SalarySlip.year < today.year,
                and_(SalarySlip.year == today.year, SalarySlip.month < today.month),
            ),
        )
        .order_by(SalarySlip.year.desc(), SalarySlip.month.desc())
        .all()
    )
    return slips


@router.get("/my-slips/{year}/{month}", response_model=SalarySlipResponse)
def get_my_slip(
    year: int,
    month: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    today = date.today()
    if year > today.year or (year == today.year and month >= today.month):
        raise HTTPException(status_code=404, detail="Salary slip not available for current or future months")

    slip = (
        db.query(SalarySlip)
        .filter(
            SalarySlip.user_id == current_user.id,
            SalarySlip.year == year,
            SalarySlip.month == month,
            SalarySlip.is_published == True,  # noqa: E712
        )
        .first()
    )
    if not slip:
        raise HTTPException(status_code=404, detail="No salary slip found for this period")
    return _build_response(slip, db)


@router.post("/slips", response_model=SalarySlipResponse)
def create_slip(
    data: SalarySlipCreate,
    current_user: User = Depends(_require_admin_or_hr),
    db: Session = Depends(get_db),
):
    existing = (
        db.query(SalarySlip)
        .filter(
            SalarySlip.user_id == data.user_id,
            SalarySlip.year == data.year,
            SalarySlip.month == data.month,
        )
        .first()
    )
    if existing:
        raise HTTPException(status_code=409, detail="Salary slip already exists for this employee and period")

    slip = SalarySlip(**data.model_dump())
    db.add(slip)
    db.commit()
    db.refresh(slip)
    return _build_response(slip, db)


@router.put("/slips/{slip_id}", response_model=SalarySlipResponse)
def update_slip(
    slip_id: int,
    data: SalarySlipCreate,
    current_user: User = Depends(_require_admin_or_hr),
    db: Session = Depends(get_db),
):
    slip = db.query(SalarySlip).filter(SalarySlip.id == slip_id).first()
    if not slip:
        raise HTTPException(status_code=404, detail="Salary slip not found")
    for field, value in data.model_dump().items():
        setattr(slip, field, value)
    db.commit()
    db.refresh(slip)
    return _build_response(slip, db)
