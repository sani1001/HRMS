from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from datetime import date
from typing import Optional
from pydantic import BaseModel

from app.core.database import get_db
from app.api.dependencies.auth import get_current_user
from app.core.permissions import require_task_access
from app.models.user import User
from app.models.pm_project import Project
from app.models.pm_team import PMTeam
from app.models.pm_assignment import EmployeeAssignment, TransferHistory
from app.models.pm_task import PMTask, PMTaskComment

router = APIRouter()

PM_ROLES = ("project_manager", "product_owner", "admin", "director")


def _pm_required(current_user: User = Depends(get_current_user)) -> User:
    if current_user.role not in PM_ROLES:
        raise HTTPException(status_code=403, detail="Project Manager access required")
    return current_user


# ── helpers ──────────────────────────────────────────────────

def _project_out(p: Project) -> dict:
    return {
        "id": p.id,
        "name": p.name,
        "description": p.description,
        "status": p.status,
        "client_name": p.client_name,
        "budget": p.budget,
        "start_date": p.start_date.isoformat() if p.start_date else None,
        "end_date": p.end_date.isoformat() if p.end_date else None,
        "task_counts": {
            "total": len(p.tasks),
            "todo": sum(1 for t in p.tasks if t.status == "todo"),
            "in_progress": sum(1 for t in p.tasks if t.status == "in_progress"),
            "done": sum(1 for t in p.tasks if t.status == "done"),
            "blocked": sum(1 for t in p.tasks if t.status == "blocked"),
        },
        "member_count": len(p.assignments),
        "created_at": p.created_at.isoformat() if p.created_at else None,
    }


def _task_out(t: PMTask) -> dict:
    return {
        "id": t.id,
        "project_id": t.project_id,
        "project_name": t.project.name if t.project else "",
        "title": t.title,
        "description": t.description,
        "assignee_id": t.assignee_id,
        "assignee_name": f"{t.assignee.first_name} {t.assignee.last_name}" if t.assignee else None,
        "status": t.status,
        "priority": t.priority,
        "due_date": t.due_date.isoformat() if t.due_date else None,
        "comments": [
            {
                "id": c.id,
                "content": c.content,
                "author_name": f"{c.author.first_name} {c.author.last_name}" if c.author else "",
                "created_at": c.created_at.isoformat() if c.created_at else None,
            }
            for c in t.comments
        ],
        "created_at": t.created_at.isoformat() if t.created_at else None,
    }


# ── PROJECTS ─────────────────────────────────────────────────

class ProjectCreate(BaseModel):
    name: str
    description: Optional[str] = None
    status: str = "planning"
    client_name: Optional[str] = None
    budget: Optional[float] = None
    start_date: Optional[str] = None
    end_date: Optional[str] = None


@router.get("/projects")
def list_projects(
    current_user: User = Depends(_pm_required),
    db: Session = Depends(get_db),
):
    projects = db.query(Project).order_by(Project.created_at.desc()).all()
    return [_project_out(p) for p in projects]


@router.post("/projects")
def create_project(
    data: ProjectCreate,
    current_user: User = Depends(_pm_required),
    db: Session = Depends(get_db),
):
    proj = Project(
        name=data.name,
        description=data.description,
        status=data.status,
        client_name=data.client_name,
        budget=data.budget,
        start_date=date.fromisoformat(data.start_date) if data.start_date else None,
        end_date=date.fromisoformat(data.end_date) if data.end_date else None,
        created_by=current_user.id,
    )
    db.add(proj)
    db.commit()
    db.refresh(proj)
    return _project_out(proj)


@router.patch("/projects/{project_id}")
def update_project(
    project_id: int,
    data: ProjectCreate,
    current_user: User = Depends(_pm_required),
    db: Session = Depends(get_db),
):
    proj = db.query(Project).filter(Project.id == project_id).first()
    if not proj:
        raise HTTPException(status_code=404, detail="Project not found")
    proj.name = data.name
    proj.description = data.description
    proj.status = data.status
    proj.client_name = data.client_name
    proj.budget = data.budget
    proj.start_date = date.fromisoformat(data.start_date) if data.start_date else None
    proj.end_date = date.fromisoformat(data.end_date) if data.end_date else None
    db.commit()
    db.refresh(proj)
    return _project_out(proj)


@router.delete("/projects/{project_id}")
def delete_project(
    project_id: int,
    current_user: User = Depends(_pm_required),
    db: Session = Depends(get_db),
):
    proj = db.query(Project).filter(Project.id == project_id).first()
    if not proj:
        raise HTTPException(status_code=404, detail="Project not found")
    db.delete(proj)
    db.commit()
    return {"status": "deleted"}


# ── TEAMS ────────────────────────────────────────────────────

class TeamCreate(BaseModel):
    name: str
    description: Optional[str] = None
    team_lead_id: Optional[int] = None


@router.get("/teams")
def list_teams(
    current_user: User = Depends(_pm_required),
    db: Session = Depends(get_db),
):
    teams = db.query(PMTeam).order_by(PMTeam.created_at.desc()).all()
    return [
        {
            "id": t.id,
            "name": t.name,
            "description": t.description,
            "team_lead_id": t.team_lead_id,
            "team_lead_name": f"{t.team_lead.first_name} {t.team_lead.last_name}" if t.team_lead else None,
            "members": [
                {"id": m.id, "name": f"{m.first_name} {m.last_name}", "role": m.role}
                for m in t.members
            ],
            "member_count": len(t.members),
        }
        for t in teams
    ]


@router.post("/teams")
def create_team(
    data: TeamCreate,
    current_user: User = Depends(_pm_required),
    db: Session = Depends(get_db),
):
    team = PMTeam(name=data.name, description=data.description, team_lead_id=data.team_lead_id)
    db.add(team)
    db.commit()
    db.refresh(team)
    return {"id": team.id, "name": team.name, "description": team.description, "member_count": 0, "members": [], "team_lead_id": team.team_lead_id, "team_lead_name": None}


@router.patch("/teams/{team_id}")
def update_team(
    team_id: int,
    data: TeamCreate,
    current_user: User = Depends(_pm_required),
    db: Session = Depends(get_db),
):
    team = db.query(PMTeam).filter(PMTeam.id == team_id).first()
    if not team:
        raise HTTPException(status_code=404, detail="Team not found")
    team.name = data.name
    team.description = data.description
    team.team_lead_id = data.team_lead_id
    db.commit()
    return {"status": "updated"}


@router.post("/teams/{team_id}/members/{user_id}")
def add_team_member(
    team_id: int,
    user_id: int,
    current_user: User = Depends(_pm_required),
    db: Session = Depends(get_db),
):
    team = db.query(PMTeam).filter(PMTeam.id == team_id).first()
    if not team:
        raise HTTPException(status_code=404, detail="Team not found")
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    if user not in team.members:
        team.members.append(user)
        db.commit()
    return {"status": "added"}


@router.delete("/teams/{team_id}/members/{user_id}")
def remove_team_member(
    team_id: int,
    user_id: int,
    current_user: User = Depends(_pm_required),
    db: Session = Depends(get_db),
):
    team = db.query(PMTeam).filter(PMTeam.id == team_id).first()
    if not team:
        raise HTTPException(status_code=404, detail="Team not found")
    user = db.query(User).filter(User.id == user_id).first()
    if user and user in team.members:
        team.members.remove(user)
        db.commit()
    return {"status": "removed"}


@router.delete("/teams/{team_id}")
def delete_team(
    team_id: int,
    current_user: User = Depends(_pm_required),
    db: Session = Depends(get_db),
):
    team = db.query(PMTeam).filter(PMTeam.id == team_id).first()
    if not team:
        raise HTTPException(status_code=404, detail="Team not found")
    db.delete(team)
    db.commit()
    return {"status": "deleted"}


# ── ASSIGNMENTS ───────────────────────────────────────────────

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
    q = db.query(EmployeeAssignment)
    if project_id:
        q = q.filter(EmployeeAssignment.project_id == project_id)
    if active_only:
        q = q.filter(EmployeeAssignment.is_active == True)
    assignments = q.order_by(EmployeeAssignment.created_at.desc()).all()
    return [
        {
            "id": a.id,
            "user_id": a.user_id,
            "user_name": f"{a.user.first_name} {a.user.last_name}" if a.user else "",
            "project_id": a.project_id,
            "project_name": a.project.name if a.project else "",
            "role": a.role,
            "assigned_from": a.assigned_from.isoformat() if a.assigned_from else None,
            "assigned_until": a.assigned_until.isoformat() if a.assigned_until else None,
            "is_active": a.is_active,
            "notes": a.notes,
        }
        for a in assignments
    ]


@router.post("/assignments")
def create_assignment(
    data: AssignmentCreate,
    current_user: User = Depends(_pm_required),
    db: Session = Depends(get_db),
):
    assignment = EmployeeAssignment(
        user_id=data.user_id,
        project_id=data.project_id,
        role=data.role,
        assigned_from=date.fromisoformat(data.assigned_from),
        assigned_until=date.fromisoformat(data.assigned_until) if data.assigned_until else None,
        is_active=True,
        notes=data.notes,
    )
    db.add(assignment)
    db.commit()
    db.refresh(assignment)
    return {"id": assignment.id, "status": "created"}


@router.patch("/assignments/{assignment_id}")
def update_assignment(
    assignment_id: int,
    data: AssignmentUpdate,
    current_user: User = Depends(_pm_required),
    db: Session = Depends(get_db),
):
    a = db.query(EmployeeAssignment).filter(EmployeeAssignment.id == assignment_id).first()
    if not a:
        raise HTTPException(status_code=404, detail="Assignment not found")
    if data.is_active is not None:
        a.is_active = data.is_active
    if data.assigned_until is not None:
        a.assigned_until = date.fromisoformat(data.assigned_until) if data.assigned_until else None
    if data.notes is not None:
        a.notes = data.notes
    db.commit()
    return {"status": "updated"}


# ── TASKS ─────────────────────────────────────────────────────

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
    q = db.query(PMTask)
    if project_id:
        q = q.filter(PMTask.project_id == project_id)
    if assignee_id:
        q = q.filter(PMTask.assignee_id == assignee_id)
    if status:
        q = q.filter(PMTask.status == status)
    tasks = q.order_by(PMTask.created_at.desc()).all()
    return [_task_out(t) for t in tasks]


@router.post("/tasks")
def create_task(
    data: TaskCreate,
    current_user: User = Depends(_pm_required),
    db: Session = Depends(get_db),
):
    task = PMTask(
        project_id=data.project_id,
        title=data.title,
        description=data.description,
        assignee_id=data.assignee_id,
        status=data.status,
        priority=data.priority,
        due_date=date.fromisoformat(data.due_date) if data.due_date else None,
        created_by=current_user.id,
    )
    db.add(task)
    db.commit()
    db.refresh(task)
    return _task_out(task)


@router.patch("/tasks/{task_id}")
def update_task(
    task_id: int,
    data: TaskCreate,
    current_user: User = Depends(_pm_required),
    db: Session = Depends(get_db),
):
    task = db.query(PMTask).filter(PMTask.id == task_id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    task.title = data.title
    task.description = data.description
    task.assignee_id = data.assignee_id
    task.status = data.status
    task.priority = data.priority
    task.due_date = date.fromisoformat(data.due_date) if data.due_date else None
    db.commit()
    db.refresh(task)
    return _task_out(task)


@router.delete("/tasks/{task_id}")
def delete_task(
    task_id: int,
    current_user: User = Depends(_pm_required),
    db: Session = Depends(get_db),
):
    task = db.query(PMTask).filter(PMTask.id == task_id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    db.delete(task)
    db.commit()
    return {"status": "deleted"}


@router.post("/tasks/{task_id}/comments")
def add_task_comment(
    task_id: int,
    data: CommentCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    task = db.query(PMTask).filter(PMTask.id == task_id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    require_task_access(current_user, task, db)
    comment = PMTaskComment(
        task_id=task_id,
        author_id=current_user.id,
        content=data.content.strip(),
    )
    db.add(comment)
    db.commit()
    db.refresh(comment)
    return {
        "id": comment.id,
        "content": comment.content,
        "author_name": f"{current_user.first_name} {current_user.last_name}",
        "created_at": comment.created_at.isoformat() if comment.created_at else None,
    }


# ── REPORTS ──────────────────────────────────────────────────

@router.get("/reports/summary")
def reports_summary(
    current_user: User = Depends(_pm_required),
    db: Session = Depends(get_db),
):
    proj_by_status = {s: db.query(Project).filter(Project.status == s).count()
                      for s in ("planning", "active", "on_hold", "completed")}
    task_by_status = {s: db.query(PMTask).filter(PMTask.status == s).count()
                      for s in ("todo", "in_progress", "done", "blocked")}
    task_by_priority = {p: db.query(PMTask).filter(PMTask.priority == p).count()
                        for p in ("low", "medium", "high", "critical")}
    return {
        "projects": {"total": db.query(Project).count(), "by_status": proj_by_status},
        "tasks": {"total": db.query(PMTask).count(), "by_status": task_by_status, "by_priority": task_by_priority},
        "assignments": {"active": db.query(EmployeeAssignment).filter(EmployeeAssignment.is_active == True).count()},
        "teams": {"total": db.query(PMTeam).count()},
    }


@router.get("/reports/projects")
def reports_projects(
    current_user: User = Depends(_pm_required),
    db: Session = Depends(get_db),
):
    projects = db.query(Project).order_by(Project.created_at.desc()).all()
    return [
        {
            "id": p.id,
            "name": p.name,
            "status": p.status,
            "client_name": p.client_name,
            "start_date": p.start_date.isoformat() if p.start_date else None,
            "end_date": p.end_date.isoformat() if p.end_date else None,
            "tasks_total": len(p.tasks),
            "tasks_done": sum(1 for t in p.tasks if t.status == "done"),
            "tasks_blocked": sum(1 for t in p.tasks if t.status == "blocked"),
            "members": len(p.assignments),
            "completion_pct": (
                round(sum(1 for t in p.tasks if t.status == "done") / len(p.tasks) * 100)
                if p.tasks else 0
            ),
        }
        for p in projects
    ]


# ── PRODUCTIVITY ──────────────────────────────────────────────

@router.get("/productivity")
def productivity(
    current_user: User = Depends(_pm_required),
    db: Session = Depends(get_db),
):
    users = (
        db.query(User)
        .filter(User.is_active == True, User.role != "admin", User.is_system == False)
        .all()
    )
    result = []
    for u in users:
        tasks = db.query(PMTask).filter(PMTask.assignee_id == u.id).all()
        has_assignment = db.query(EmployeeAssignment).filter(
            EmployeeAssignment.user_id == u.id, EmployeeAssignment.is_active == True
        ).first()
        if not tasks and not has_assignment:
            continue
        total = len(tasks)
        done = sum(1 for t in tasks if t.status == "done")
        result.append({
            "user_id": u.id,
            "name": f"{u.first_name} {u.last_name}",
            "role": u.role,
            "tasks_total": total,
            "tasks_done": done,
            "tasks_in_progress": sum(1 for t in tasks if t.status == "in_progress"),
            "tasks_blocked": sum(1 for t in tasks if t.status == "blocked"),
            "completion_rate": round(done / total * 100) if total else 0,
            "projects_count": len(set(t.project_id for t in tasks)),
        })
    result.sort(key=lambda x: x["completion_rate"], reverse=True)
    return result


# ── EMPLOYEES (for dropdowns) ─────────────────────────────────

@router.get("/employees")
def list_employees(
    current_user: User = Depends(_pm_required),
    db: Session = Depends(get_db),
):
    users = (
        db.query(User)
        .filter(User.is_active == True, User.is_system == False)
        .order_by(User.first_name)
        .all()
    )
    return [{"id": u.id, "name": f"{u.first_name} {u.last_name}", "role": u.role, "email": u.email}
            for u in users]


# ─────────────────────────────────────────────────────────────
# PM LEAVE MANAGEMENT
# ─────────────────────────────────────────────────────────────

def _find_team_member_ids(pm_user_id: int, db: Session) -> list:
    """BFS down the manager chain to find all employees who report to this PM."""
    from app.models.employee_profile import EmployeeProfile
    all_profiles = db.query(EmployeeProfile).all()
    manages: dict = {}
    for p in all_profiles:
        if p.manager_id:
            manages.setdefault(p.manager_id, []).append(p.user_id)
    result = []
    queue = [pm_user_id]
    visited = {pm_user_id}
    while queue:
        current = queue.pop(0)
        for uid in manages.get(current, []):
            if uid not in visited:
                visited.add(uid)
                result.append(uid)
                queue.append(uid)
    return result


@router.get("/leaves")
def pm_team_leaves(
    status: str = Query(None),
    current_user: User = Depends(_pm_required),
    db: Session = Depends(get_db),
):
    from app.models.leave import Leave
    from app.models.employee_profile import EmployeeProfile
    team_ids = _find_team_member_ids(current_user.id, db)
    if not team_ids:
        return []
    q = db.query(Leave).filter(Leave.user_id.in_(team_ids))
    if status:
        q = q.filter(Leave.status == status)
    leaves = q.order_by(Leave.id.desc()).all()
    result = []
    for lv in leaves:
        u = lv.user
        p = db.query(EmployeeProfile).filter(EmployeeProfile.user_id == lv.user_id).first()
        result.append({
            "id": lv.id,
            "user_id": lv.user_id,
            "employee_name": f"{u.first_name} {u.last_name}" if u else "Unknown",
            "employee_email": u.email if u else None,
            "designation": p.designation if p else None,
            "department": p.department if p else None,
            "leave_type": lv.leave_type,
            "start_date": lv.start_date.isoformat(),
            "end_date": lv.end_date.isoformat(),
            "reason": lv.reason,
            "status": lv.status,
            "days": (lv.end_date - lv.start_date).days + 1,
        })
    return result


@router.post("/leaves/{leave_id}/approve")
def pm_approve_leave(
    leave_id: int,
    current_user: User = Depends(_pm_required),
    db: Session = Depends(get_db),
):
    from app.models.leave import Leave
    from app.core.email import send_email, leave_pm_decision_to_hr_html
    lv = db.query(Leave).filter(Leave.id == leave_id).first()
    if not lv:
        raise HTTPException(status_code=404, detail="Leave not found")
    if lv.status != "pending":
        raise HTTPException(status_code=400, detail=f"Leave is already {lv.status}")
    # Verify this employee is in PM's team
    team_ids = _find_team_member_ids(current_user.id, db)
    if lv.user_id not in team_ids:
        raise HTTPException(status_code=403, detail="This employee is not in your team")
    lv.status = "pm_approved"
    db.commit()
    # Email all HR users
    employee = lv.user
    pm_name = f"{current_user.first_name} {current_user.last_name}"
    employee_name = f"{employee.first_name} {employee.last_name}" if employee else "Employee"
    days = (lv.end_date - lv.start_date).days + 1
    hr_users = db.query(User).filter(
        User.role.in_(("hr", "product_owner")),
        User.is_active == True,  # noqa: E712
    ).all()
    html = leave_pm_decision_to_hr_html(
        employee_name, pm_name, lv.leave_type,
        lv.start_date.isoformat(), lv.end_date.isoformat(), days,
    )
    for hr in hr_users:
        send_email(hr.email, f"PM Approved — HR Action Needed ({employee_name})", html)
    return {"status": "pm_approved"}


@router.post("/leaves/{leave_id}/reject")
def pm_reject_leave(
    leave_id: int,
    current_user: User = Depends(_pm_required),
    db: Session = Depends(get_db),
):
    from app.models.leave import Leave
    from app.models.leave_balance import LeaveBalance
    from app.core.email import send_email, leave_pm_rejected_html
    from app.api.v1.endpoints.leaves import _BALANCE_MAP
    lv = db.query(Leave).filter(Leave.id == leave_id).first()
    if not lv:
        raise HTTPException(status_code=404, detail="Leave not found")
    if lv.status != "pending":
        raise HTTPException(status_code=400, detail=f"Leave is already {lv.status}")
    team_ids = _find_team_member_ids(current_user.id, db)
    if lv.user_id not in team_ids:
        raise HTTPException(status_code=403, detail="This employee is not in your team")
    days = (lv.end_date - lv.start_date).days + 1
    leave_type = lv.leave_type.lower()
    lv.status = "pm_rejected"
    db.commit()
    # Restore balance
    if leave_type in _BALANCE_MAP:
        balance = db.query(LeaveBalance).filter(
            LeaveBalance.user_id == lv.user_id,
            LeaveBalance.year == lv.start_date.year,
        ).first()
        if balance:
            _, used_field = _BALANCE_MAP[leave_type]
            setattr(balance, used_field, max(0, getattr(balance, used_field) - days))
            db.commit()
    # Email employee
    employee = lv.user
    if employee and employee.email:
        send_email(
            employee.email,
            "Leave Request Rejected by Project Manager",
            leave_pm_rejected_html(
                employee.first_name, lv.leave_type,
                lv.start_date.isoformat(), lv.end_date.isoformat(), days,
            ),
        )
    return {"status": "pm_rejected"}


# ─────────────────────────────────────────────────────────────
# PM HIERARCHY MANAGEMENT
# ─────────────────────────────────────────────────────────────

class SetManagerRequest(BaseModel):
    manager_id: int | None = None


@router.get("/hierarchy/employees")
def pm_hierarchy_employees(
    current_user: User = Depends(_pm_required),
    db: Session = Depends(get_db),
):
    """Return all active non-system employees with their current manager info."""
    from app.models.employee_profile import EmployeeProfile
    users = (
        db.query(User)
        .filter(User.is_active == True, User.is_system == False)  # noqa: E712
        .order_by(User.first_name)
        .all()
    )
    result = []
    for u in users:
        p = u.profile
        result.append({
            "id": u.id,
            "name": f"{u.first_name} {u.last_name}",
            "role": u.role,
            "designation": p.designation if p else None,
            "department": p.department if p else None,
            "photo_url": p.photo_url if p else None,
            "manager_id": p.manager_id if p else None,
        })
    return result


@router.put("/employees/{user_id}/set-manager")
def set_employee_manager(
    user_id: int,
    payload: SetManagerRequest,
    current_user: User = Depends(_pm_required),
    db: Session = Depends(get_db),
):
    from app.models.employee_profile import EmployeeProfile
    target = db.query(User).filter(User.id == user_id, User.is_system == False).first()
    if not target:
        raise HTTPException(status_code=404, detail="Employee not found")
    # Prevent circular reference
    if payload.manager_id == user_id:
        raise HTTPException(status_code=400, detail="An employee cannot be their own manager")
    profile = db.query(EmployeeProfile).filter(EmployeeProfile.user_id == user_id).first()
    if not profile:
        profile = EmployeeProfile(user_id=user_id)
        db.add(profile)
    profile.manager_id = payload.manager_id
    db.commit()
    return {"user_id": user_id, "manager_id": payload.manager_id}
