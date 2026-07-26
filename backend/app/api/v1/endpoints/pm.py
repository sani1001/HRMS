from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Optional

from app.core.database import get_db
from app.api.dependencies.auth import get_current_user
from app.models.user import User
from app.services import pm_service

router = APIRouter()

PM_ROLES = ("project_manager", "product_owner", "admin", "director")


def _pm_required(current_user: User = Depends(get_current_user)) -> User:
    if current_user.role not in PM_ROLES:
        raise HTTPException(status_code=403, detail="Project Manager access required")
    return current_user


# ── HIERARCHY ─────────────────────────────────────────────────────────────

class SetManagerRequest(BaseModel):
    manager_id: int | None = None


@router.get("/hierarchy/employees")
def pm_hierarchy_employees(current_user: User = Depends(_pm_required), db: Session = Depends(get_db)):
    return pm_service.pm_hierarchy_employees(db)


@router.put("/employees/{user_id}/set-manager")
def set_employee_manager(
    user_id: int,
    payload: SetManagerRequest,
    current_user: User = Depends(_pm_required),
    db: Session = Depends(get_db),
):
    return pm_service.set_employee_manager(user_id, payload.manager_id, db)


# ── TEAM LEAVE REQUESTS ─────────────────────────────────────────────────────

@router.get("/leaves")
def pm_team_leaves(
    status: Optional[str] = Query(None),
    current_user: User = Depends(_pm_required),
    db: Session = Depends(get_db),
):
    return pm_service.pm_team_leaves(current_user.id, status, db)


@router.post("/leaves/{leave_id}/approve")
def pm_approve_leave(leave_id: int, current_user: User = Depends(_pm_required), db: Session = Depends(get_db)):
    return pm_service.pm_approve_leave(leave_id, current_user, db)


@router.post("/leaves/{leave_id}/reject")
def pm_reject_leave(leave_id: int, current_user: User = Depends(_pm_required), db: Session = Depends(get_db)):
    return pm_service.pm_reject_leave(leave_id, current_user, db)
