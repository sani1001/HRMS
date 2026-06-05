from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from typing import Optional
from pydantic import BaseModel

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


# ── PROJECTS ──────────────────────────────────────────────────────────────

class ProjectCreate(BaseModel):
    name: str
    description: Optional[str] = None
    status: str = "planning"
    client_name: Optional[str] = None
    budget: Optional[float] = None
    start_date: Optional[str] = None
    end_date: Optional[str] = None


@router.get("/projects")
def list_projects(current_user: User = Depends(_pm_required), db: Session = Depends(get_db)):
    return pm_service.list_projects(db)


@router.post("/projects")
def create_project(data: ProjectCreate, current_user: User = Depends(_pm_required), db: Session = Depends(get_db)):
    return pm_service.create_project(data.model_dump(), current_user.id, db)


@router.patch("/projects/{project_id}")
def update_project(project_id: int, data: ProjectCreate, current_user: User = Depends(_pm_required), db: Session = Depends(get_db)):
    return pm_service.update_project(project_id, data.model_dump(), db)


@router.delete("/projects/{project_id}")
def delete_project(project_id: int, current_user: User = Depends(_pm_required), db: Session = Depends(get_db)):
    return pm_service.delete_project(project_id, db)


# ── TEAMS ─────────────────────────────────────────────────────────────────

class TeamCreate(BaseModel):
    name: str
    description: Optional[str] = None
    team_lead_id: Optional[int] = None


@router.get("/teams")
def list_teams(current_user: User = Depends(_pm_required), db: Session = Depends(get_db)):
    return pm_service.list_teams(db)


@router.post("/teams")
def create_team(data: TeamCreate, current_user: User = Depends(_pm_required), db: Session = Depends(get_db)):
    return pm_service.create_team(data.name, data.description, data.team_lead_id, db)


@router.patch("/teams/{team_id}")
def update_team(team_id: int, data: TeamCreate, current_user: User = Depends(_pm_required), db: Session = Depends(get_db)):
    return pm_service.update_team(team_id, data.name, data.description, data.team_lead_id, db)


@router.post("/teams/{team_id}/members/{user_id}")
def add_team_member(team_id: int, user_id: int, current_user: User = Depends(_pm_required), db: Session = Depends(get_db)):
    return pm_service.add_team_member(team_id, user_id, db)


@router.delete("/teams/{team_id}/members/{user_id}")
def remove_team_member(team_id: int, user_id: int, current_user: User = Depends(_pm_required), db: Session = Depends(get_db)):
    return pm_service.remove_team_member(team_id, user_id, db)


@router.delete("/teams/{team_id}")
def delete_team(team_id: int, current_user: User = Depends(_pm_required), db: Session = Depends(get_db)):
    return pm_service.delete_team(team_id, db)


# ── ASSIGNMENTS ───────────────────────────────────────────────────────────

class AssignmentCreate(BaseModel):
    user_id: int
    project_id: int
    role: str = "developer"
    assigned_from: str
    assigned_until: Optional[str] = None
    notes: Optional[str] = None


class AssignmentUpdate(BaseModel):
    is_active: Optional[bool] = None
    assigned_until: Optional[str] = None
    notes: Optional[str] = None


@router.get("/assignments")
def list_assignments(
    project_id: Optional[int] = Query(None),
    active_only: bool = Query(True),
    current_user: User = Depends(_pm_required),
    db: Session = Depends(get_db),
):
    return pm_service.list_assignments(project_id, active_only, db)


@router.post("/assignments")
def create_assignment(data: AssignmentCreate, current_user: User = Depends(_pm_required), db: Session = Depends(get_db)):
    return pm_service.create_assignment(data.model_dump(), db)


@router.patch("/assignments/{assignment_id}")
def update_assignment(assignment_id: int, data: AssignmentUpdate, current_user: User = Depends(_pm_required), db: Session = Depends(get_db)):
    return pm_service.update_assignment(assignment_id, data.model_dump(exclude_unset=True), db)


# ── TASKS ─────────────────────────────────────────────────────────────────

class TaskCreate(BaseModel):
    project_id: int
    title: str
    description: Optional[str] = None
    assignee_id: Optional[int] = None
    status: str = "todo"
    priority: str = "medium"
    due_date: Optional[str] = None


class CommentCreate(BaseModel):
    content: str


@router.get("/tasks")
def list_tasks(
    project_id: Optional[int] = Query(None),
    assignee_id: Optional[int] = Query(None),
    status: Optional[str] = Query(None),
    current_user: User = Depends(_pm_required),
    db: Session = Depends(get_db),
):
    return pm_service.list_tasks(project_id, assignee_id, status, db)


@router.post("/tasks")
def create_task(data: TaskCreate, current_user: User = Depends(_pm_required), db: Session = Depends(get_db)):
    return pm_service.create_task(data.model_dump(), current_user.id, db)


@router.patch("/tasks/{task_id}")
def update_task(task_id: int, data: TaskCreate, current_user: User = Depends(_pm_required), db: Session = Depends(get_db)):
    return pm_service.update_task(task_id, data.model_dump(), db)


@router.delete("/tasks/{task_id}")
def delete_task(task_id: int, current_user: User = Depends(_pm_required), db: Session = Depends(get_db)):
    return pm_service.delete_task(task_id, db)


@router.post("/tasks/{task_id}/comments")
def add_task_comment(
    task_id: int,
    data: CommentCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return pm_service.add_task_comment(task_id, data.content, current_user, db)


# ── REPORTS ───────────────────────────────────────────────────────────────

@router.get("/reports/summary")
def reports_summary(current_user: User = Depends(_pm_required), db: Session = Depends(get_db)):
    return pm_service.reports_summary(db)


@router.get("/reports/projects")
def reports_projects(current_user: User = Depends(_pm_required), db: Session = Depends(get_db)):
    return pm_service.reports_projects(db)


@router.get("/productivity")
def productivity(current_user: User = Depends(_pm_required), db: Session = Depends(get_db)):
    return pm_service.productivity(db)


@router.get("/employees")
def list_employees(current_user: User = Depends(_pm_required), db: Session = Depends(get_db)):
    return pm_service.list_employees_dropdown(db)


# ── PM LEAVE MANAGEMENT ───────────────────────────────────────────────────

@router.get("/leaves")
def pm_team_leaves(
    status: str = Query(None),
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
