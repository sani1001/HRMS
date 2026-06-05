from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from typing import List

from app.core.database import get_db
from app.api.dependencies.auth import get_current_user
from app.models.user import User
from app.schemas.reimbursement import ReimbursementCreate, ReimbursementResponse, ReimbursementStatusUpdate
from app.services import reimbursement_service

router = APIRouter()


@router.get("/my", response_model=List[ReimbursementResponse])
def list_my_reimbursements(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return reimbursement_service.list_my_reimbursements(current_user.id, db)


@router.post("/", response_model=ReimbursementResponse)
def create_reimbursement(
    data: ReimbursementCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return reimbursement_service.create_reimbursement(current_user, data.model_dump(), db)


@router.patch("/{claim_id}/status", response_model=ReimbursementResponse)
def update_status(
    claim_id: int,
    data: ReimbursementStatusUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return reimbursement_service.update_reimbursement_status(claim_id, data.status, current_user, db)
