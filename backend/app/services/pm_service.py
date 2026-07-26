"""
PM Service — projects, teams, assignments, tasks, leaves, hierarchy.
"""

from datetime import date
from typing import Optional

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.user import User
from app.models.pm_project import Project
from app.models.pm_team import PMTeam
from app.models.pm_assignment import EmployeeAssignment
from app.models.pm_task import PMTask, PMTaskComment
from app.services.leave_service import _BALANCE_MAP, restore_leave_balance


def _project_out(p: Project) -> dict:
    return {
        "id": p.id, "name": p.name, "description": p.description,
        "status": p.status, "client_name": p.client_name, "budget": p.budget,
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
        "id": t.id, "project_id": t.project_id,
        "project_name": t.project.name if t.project else "",
        "title": t.title, "description": t.description,
        "assignee_id": t.assignee_id,
        "assignee_name": f"{t.assignee.first_name} {t.assignee.last_name}" if t.assignee else None,
        "status": t.status, "priority": t.priority,
        "due_date": t.due_date.isoformat() if t.due_date else None,
        "comments": [
            {
                "id": c.id, "content": c.content,
                "author_name": f"{c.author.first_name} {c.author.last_name}" if c.author else "",
                "created_at": c.created_at.isoformat() if c.created_at else None,
            }
            for c in t.comments
        ],
        "created_at": t.created_at.isoformat() if t.created_at else None,
    }


# ── PROJECTS ──────────────────────────────────────────────────────────────

def list_projects(db: Session) -> list:
    return [_project_out(p) for p in db.query(Project).order_by(Project.created_at.desc()).all()]


def create_project(data: dict, creator_id: int, db: Session) -> dict:
    proj = Project(
        name=data["name"], description=data.get("description"), status=data.get("status", "planning"),
        client_name=data.get("client_name"), budget=data.get("budget"),
        start_date=date.fromisoformat(data["start_date"]) if data.get("start_date") else None,
        end_date=date.fromisoformat(data["end_date"]) if data.get("end_date") else None,
        created_by=creator_id,
    )
    db.add(proj)
    db.commit()
    db.refresh(proj)
    return _project_out(proj)


def update_project(project_id: int, data: dict, db: Session) -> dict:
    proj = db.query(Project).filter(Project.id == project_id).first()
    if not proj:
        raise HTTPException(status_code=404, detail="Project not found")
    proj.name = data["name"]
    proj.description = data.get("description")
    proj.status = data.get("status", "planning")
    proj.client_name = data.get("client_name")
    proj.budget = data.get("budget")
    proj.start_date = date.fromisoformat(data["start_date"]) if data.get("start_date") else None
    proj.end_date = date.fromisoformat(data["end_date"]) if data.get("end_date") else None
    db.commit()
    db.refresh(proj)
    return _project_out(proj)


def delete_project(project_id: int, db: Session) -> dict:
    proj = db.query(Project).filter(Project.id == project_id).first()
    if not proj:
        raise HTTPException(status_code=404, detail="Project not found")
    db.delete(proj)
    db.commit()
    return {"status": "deleted"}


# ── TEAMS ─────────────────────────────────────────────────────────────────

def list_teams(db: Session) -> list:
    teams = db.query(PMTeam).order_by(PMTeam.created_at.desc()).all()
    return [
        {
            "id": t.id, "name": t.name, "description": t.description,
            "team_lead_id": t.team_lead_id,
            "team_lead_name": f"{t.team_lead.first_name} {t.team_lead.last_name}" if t.team_lead else None,
            "members": [{"id": m.id, "name": f"{m.first_name} {m.last_name}", "role": m.role} for m in t.members],
            "member_count": len(t.members),
        }
        for t in teams
    ]


def create_team(name: str, description: Optional[str], team_lead_id: Optional[int], db: Session) -> dict:
    team = PMTeam(name=name, description=description, team_lead_id=team_lead_id)
    db.add(team)
    db.commit()
    db.refresh(team)
    return {"id": team.id, "name": team.name, "description": team.description,
            "member_count": 0, "members": [], "team_lead_id": team.team_lead_id, "team_lead_name": None}


def update_team(team_id: int, name: str, description: Optional[str], team_lead_id: Optional[int], db: Session) -> dict:
    team = db.query(PMTeam).filter(PMTeam.id == team_id).first()
    if not team:
        raise HTTPException(status_code=404, detail="Team not found")
    team.name = name
    team.description = description
    team.team_lead_id = team_lead_id
    db.commit()
    return {"status": "updated"}


def add_team_member(team_id: int, user_id: int, db: Session) -> dict:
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


def remove_team_member(team_id: int, user_id: int, db: Session) -> dict:
    team = db.query(PMTeam).filter(PMTeam.id == team_id).first()
    if not team:
        raise HTTPException(status_code=404, detail="Team not found")
    user = db.query(User).filter(User.id == user_id).first()
    if user and user in team.members:
        team.members.remove(user)
        db.commit()
    return {"status": "removed"}


def delete_team(team_id: int, db: Session) -> dict:
    team = db.query(PMTeam).filter(PMTeam.id == team_id).first()
    if not team:
        raise HTTPException(status_code=404, detail="Team not found")
    db.delete(team)
    db.commit()
    return {"status": "deleted"}


# ── ASSIGNMENTS ───────────────────────────────────────────────────────────

def list_assignments(project_id: Optional[int], active_only: bool, db: Session) -> list:
    q = db.query(EmployeeAssignment)
    if project_id:
        q = q.filter(EmployeeAssignment.project_id == project_id)
    if active_only:
        q = q.filter(EmployeeAssignment.is_active == True)  # noqa: E712
    return [
        {
            "id": a.id, "user_id": a.user_id,
            "user_name": f"{a.user.first_name} {a.user.last_name}" if a.user else "",
            "project_id": a.project_id,
            "project_name": a.project.name if a.project else "",
            "role": a.role,
            "assigned_from": a.assigned_from.isoformat() if a.assigned_from else None,
            "assigned_until": a.assigned_until.isoformat() if a.assigned_until else None,
            "is_active": a.is_active, "notes": a.notes,
        }
        for a in q.order_by(EmployeeAssignment.created_at.desc()).all()
    ]


def create_assignment(data: dict, db: Session) -> dict:
    assignment = EmployeeAssignment(
        user_id=data["user_id"], project_id=data["project_id"],
        role=data.get("role", "developer"),
        assigned_from=date.fromisoformat(data["assigned_from"]),
        assigned_until=date.fromisoformat(data["assigned_until"]) if data.get("assigned_until") else None,
        is_active=True, notes=data.get("notes"),
    )
    db.add(assignment)
    db.commit()
    db.refresh(assignment)
    return {"id": assignment.id, "status": "created"}


def update_assignment(assignment_id: int, data: dict, db: Session) -> dict:
    a = db.query(EmployeeAssignment).filter(EmployeeAssignment.id == assignment_id).first()
    if not a:
        raise HTTPException(status_code=404, detail="Assignment not found")
    if data.get("is_active") is not None:
        a.is_active = data["is_active"]
    if data.get("assigned_until") is not None:
        a.assigned_until = date.fromisoformat(data["assigned_until"]) if data["assigned_until"] else None
    if data.get("notes") is not None:
        a.notes = data["notes"]
    db.commit()
    return {"status": "updated"}


# ── TASKS ─────────────────────────────────────────────────────────────────

def list_tasks(project_id: Optional[int], assignee_id: Optional[int], status: Optional[str], db: Session) -> list:
    q = db.query(PMTask)
    if project_id:
        q = q.filter(PMTask.project_id == project_id)
    if assignee_id:
        q = q.filter(PMTask.assignee_id == assignee_id)
    if status:
        q = q.filter(PMTask.status == status)
    return [_task_out(t) for t in q.order_by(PMTask.created_at.desc()).all()]


def create_task(data: dict, creator_id: int, db: Session) -> dict:
    task = PMTask(
        project_id=data["project_id"], title=data["title"],
        description=data.get("description"), assignee_id=data.get("assignee_id"),
        status=data.get("status", "todo"), priority=data.get("priority", "medium"),
        due_date=date.fromisoformat(data["due_date"]) if data.get("due_date") else None,
        created_by=creator_id,
    )
    db.add(task)
    db.commit()
    db.refresh(task)
    return _task_out(task)


def update_task(task_id: int, data: dict, db: Session) -> dict:
    task = db.query(PMTask).filter(PMTask.id == task_id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    task.title = data["title"]
    task.description = data.get("description")
    task.assignee_id = data.get("assignee_id")
    task.status = data.get("status", "todo")
    task.priority = data.get("priority", "medium")
    task.due_date = date.fromisoformat(data["due_date"]) if data.get("due_date") else None
    db.commit()
    db.refresh(task)
    return _task_out(task)


def delete_task(task_id: int, db: Session) -> dict:
    task = db.query(PMTask).filter(PMTask.id == task_id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    db.delete(task)
    db.commit()
    return {"status": "deleted"}


def add_task_comment(task_id: int, content: str, current_user: User, db: Session) -> dict:
    from app.core.permissions import require_task_access
    task = db.query(PMTask).filter(PMTask.id == task_id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    require_task_access(current_user, task, db)
    comment = PMTaskComment(task_id=task_id, author_id=current_user.id, content=content.strip())
    db.add(comment)
    db.commit()
    db.refresh(comment)
    return {
        "id": comment.id, "content": comment.content,
        "author_name": f"{current_user.first_name} {current_user.last_name}",
        "created_at": comment.created_at.isoformat() if comment.created_at else None,
    }


# ── REPORTS ───────────────────────────────────────────────────────────────

def reports_summary(db: Session) -> dict:
    proj_by_status = {s: db.query(Project).filter(Project.status == s).count()
                      for s in ("planning", "active", "on_hold", "completed")}
    task_by_status = {s: db.query(PMTask).filter(PMTask.status == s).count()
                      for s in ("todo", "in_progress", "done", "blocked")}
    task_by_priority = {p: db.query(PMTask).filter(PMTask.priority == p).count()
                        for p in ("low", "medium", "high", "critical")}
    return {
        "projects": {"total": db.query(Project).count(), "by_status": proj_by_status},
        "tasks": {"total": db.query(PMTask).count(), "by_status": task_by_status, "by_priority": task_by_priority},
        "assignments": {"active": db.query(EmployeeAssignment).filter(EmployeeAssignment.is_active == True).count()},  # noqa: E712
        "teams": {"total": db.query(PMTeam).count()},
    }


def reports_projects(db: Session) -> list:
    projects = db.query(Project).order_by(Project.created_at.desc()).all()
    return [
        {
            "id": p.id, "name": p.name, "status": p.status, "client_name": p.client_name,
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


def productivity(db: Session) -> list:
    users = db.query(User).filter(
        User.is_active == True, User.role != "admin", User.is_system == False  # noqa: E712
    ).all()
    result = []
    for u in users:
        tasks = db.query(PMTask).filter(PMTask.assignee_id == u.id).all()
        has_assignment = db.query(EmployeeAssignment).filter(
            EmployeeAssignment.user_id == u.id, EmployeeAssignment.is_active == True  # noqa: E712
        ).first()
        if not tasks and not has_assignment:
            continue
        total = len(tasks)
        done = sum(1 for t in tasks if t.status == "done")
        result.append({
            "user_id": u.id, "name": f"{u.first_name} {u.last_name}", "role": u.role,
            "tasks_total": total, "tasks_done": done,
            "tasks_in_progress": sum(1 for t in tasks if t.status == "in_progress"),
            "tasks_blocked": sum(1 for t in tasks if t.status == "blocked"),
            "completion_rate": round(done / total * 100) if total else 0,
            "projects_count": len(set(t.project_id for t in tasks)),
        })
    result.sort(key=lambda x: x["completion_rate"], reverse=True)
    return result


def list_employees_dropdown(db: Session) -> list:
    users = db.query(User).filter(
        User.is_active == True, User.is_system == False  # noqa: E712
    ).order_by(User.first_name).all()
    return [{"id": u.id, "name": f"{u.first_name} {u.last_name}", "role": u.role, "email": u.email} for u in users]


# ── PM LEAVE MANAGEMENT ───────────────────────────────────────────────────

def find_team_member_ids(pm_user_id: int, db: Session) -> list:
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


def pm_team_leaves(pm_user_id: int, status: Optional[str], db: Session) -> list:
    from app.models.leave import Leave
    from app.models.employee_profile import EmployeeProfile
    team_ids = find_team_member_ids(pm_user_id, db)
    if not team_ids:
        return []
    q = db.query(Leave).filter(Leave.user_id.in_(team_ids))
    if status:
        q = q.filter(Leave.status == status)
    result = []
    for lv in q.order_by(Leave.id.desc()).all():
        u = lv.user
        p = db.query(EmployeeProfile).filter(EmployeeProfile.user_id == lv.user_id).first()
        result.append({
            "id": lv.id, "user_id": lv.user_id,
            "employee_name": f"{u.first_name} {u.last_name}" if u else "Unknown",
            "employee_email": u.email if u else None,
            "designation": p.designation if p else None,
            "department": p.department if p else None,
            "leave_type": lv.leave_type,
            "start_date": lv.start_date.isoformat(),
            "end_date": lv.end_date.isoformat(),
            "reason": lv.reason, "status": lv.status,
            "days": (lv.end_date - lv.start_date).days + 1,
        })
    return result


def pm_approve_leave(leave_id: int, current_user: User, db: Session) -> dict:
    from app.models.leave import Leave
    from app.core.email import send_email, leave_pm_decision_to_hr_html, leave_pm_approved_to_employee_html
    from app.services.notification_service import push as push_notif
    lv = db.query(Leave).filter(Leave.id == leave_id).first()
    if not lv:
        raise HTTPException(status_code=404, detail="Leave not found")
    if lv.status != "pending":
        raise HTTPException(status_code=400, detail=f"Leave is already {lv.status}")
    team_ids = find_team_member_ids(current_user.id, db)
    if lv.user_id not in team_ids:
        raise HTTPException(status_code=403, detail="This employee is not in your team")
    lv.status = "pm_approved"
    db.commit()
    employee = lv.user
    pm_name = f"{current_user.first_name} {current_user.last_name}"
    employee_name = f"{employee.first_name} {employee.last_name}" if employee else "Employee"
    days = (lv.end_date - lv.start_date).days + 1

    hr_users = db.query(User).filter(
        User.role.in_(("hr", "product_owner")), User.is_active == True,  # noqa: E712
    ).all()
    hr_html = leave_pm_decision_to_hr_html(
        employee_name, pm_name, lv.leave_type,
        lv.start_date.isoformat(), lv.end_date.isoformat(), days,
    )
    for hr in hr_users:
        send_email(hr.email, f"PM Approved — HR Action Needed ({employee_name})", hr_html)

    if employee:
        push_notif(
            db, employee.id,
            title="Leave Approved by Your Project Manager",
            body=f"Your {lv.leave_type} leave ({days} day{'s' if days != 1 else ''}) has been approved by {pm_name} and is now with HR for final approval.",
            notif_type="leave", related_id=lv.id,
        )
        db.commit()
        if employee.email:
            send_email(
                employee.email,
                "Leave Approved by Your Project Manager",
                leave_pm_approved_to_employee_html(
                    employee.first_name, lv.leave_type,
                    lv.start_date.isoformat(), lv.end_date.isoformat(), days,
                ),
            )
    return {"status": "pm_approved"}


def pm_reject_leave(leave_id: int, current_user: User, db: Session) -> dict:
    from app.models.leave import Leave
    from app.core.email import send_email, leave_pm_rejected_html
    lv = db.query(Leave).filter(Leave.id == leave_id).first()
    if not lv:
        raise HTTPException(status_code=404, detail="Leave not found")
    if lv.status != "pending":
        raise HTTPException(status_code=400, detail=f"Leave is already {lv.status}")
    team_ids = find_team_member_ids(current_user.id, db)
    if lv.user_id not in team_ids:
        raise HTTPException(status_code=403, detail="This employee is not in your team")
    lv.status = "pm_rejected"
    db.commit()
    restore_leave_balance(lv, db)
    employee = lv.user
    if employee and employee.email:
        days = (lv.end_date - lv.start_date).days + 1
        send_email(
            employee.email,
            "Leave Request Rejected by Project Manager",
            leave_pm_rejected_html(
                employee.first_name, lv.leave_type,
                lv.start_date.isoformat(), lv.end_date.isoformat(), days,
            ),
        )
    return {"status": "pm_rejected"}


# ── HIERARCHY ─────────────────────────────────────────────────────────────

def pm_hierarchy_employees(db: Session) -> list:
    users = db.query(User).filter(
        User.is_active == True, User.is_system == False  # noqa: E712
    ).order_by(User.first_name).all()
    result = []
    for u in users:
        p = u.profile
        result.append({
            "id": u.id, "name": f"{u.first_name} {u.last_name}", "role": u.role,
            "designation": p.designation if p else None,
            "department": p.department if p else None,
            "photo_url": p.photo_url if p else None,
            "manager_id": p.manager_id if p else None,
        })
    return result


def set_employee_manager(user_id: int, manager_id: Optional[int], db: Session) -> dict:
    from app.models.employee_profile import EmployeeProfile
    target = db.query(User).filter(User.id == user_id, User.is_system == False).first()  # noqa: E712
    if not target:
        raise HTTPException(status_code=404, detail="Employee not found")
    if manager_id == user_id:
        raise HTTPException(status_code=400, detail="An employee cannot be their own manager")
    profile = db.query(EmployeeProfile).filter(EmployeeProfile.user_id == user_id).first()
    if not profile:
        profile = EmployeeProfile(user_id=user_id)
        db.add(profile)
    profile.manager_id = manager_id
    db.commit()
    return {"user_id": user_id, "manager_id": manager_id}
