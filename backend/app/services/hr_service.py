"""
HR Service — all business logic and database operations for the HR domain.
"""

import calendar as _cal
import uuid as _uuid
from datetime import date, datetime, timezone, timedelta
from typing import Optional

from fastapi import HTTPException
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.models.user import User
from app.models.employee_profile import EmployeeProfile
from app.models.leave import Leave
from app.models.leave_balance import LeaveBalance
from app.models.attendance import Attendance
from app.models.resignation import Resignation
from app.models.reimbursement import Reimbursement
from app.models.salary_slip import SalarySlip
from app.models.support_ticket import SupportTicket
from app.models.recruitment import JobOpening, Candidate, CandidateHistory
from app.models.vendor import Vendor
from app.models.holiday import Holiday
from app.services.leave_service import (
    get_or_create_balance, balance_dict, _BALANCE_MAP, restore_leave_balance,
)


def generate_employee_id(db: Session) -> str:
    """Next sequential PLS### code, based on the highest existing number."""
    max_num = 0
    for (eid,) in db.query(User.employee_id).filter(User.employee_id.isnot(None)):
        if eid and eid.startswith(("PLS", "ART")) and eid[3:].isdigit():
            max_num = max(max_num, int(eid[3:]))
    return f"PLS{max_num + 1:03d}"


# ── HR DASHBOARD ──────────────────────────────────────────────────────────

def get_hr_dashboard(db: Session) -> dict:
    today = date.today()
    month_start = today.replace(day=1)
    _IST = timezone(timedelta(hours=5, minutes=30))

    total_employees = db.query(User).filter(
        User.is_active == True, User.role != "admin", User.is_system == False,  # noqa: E712
    ).count()
    on_hold = db.query(User).filter(User.account_status == "on_hold").count()
    on_notice = db.query(User).filter(User.account_status == "notice_period").count()
    present_today = db.query(Attendance).filter(
        Attendance.date == today, Attendance.punch_in.isnot(None),
    ).count()
    on_leave_today = db.query(Leave).filter(
        Leave.start_date <= today, Leave.end_date >= today, Leave.status == "approved",
    ).count()
    absent_today = max(0, total_employees - present_today - on_leave_today)
    pending_leaves = db.query(Leave).filter(Leave.status == "pending").count()
    pending_claims = db.query(Reimbursement).filter(Reimbursement.status == "submitted").count()
    pending_resignations = db.query(Resignation).filter(Resignation.status.in_(("pending_hr", "pending_admin"))).count()
    new_hires = db.query(User).filter(
        User.created_at >= datetime.combine(month_start, datetime.min.time()).replace(tzinfo=timezone.utc),
        User.role != "admin", User.is_system == False,  # noqa: E712
    ).count()
    open_tickets = db.query(SupportTicket).filter(
        SupportTicket.status.in_(["open", "in_progress"])
    ).count()
    salary_published = db.query(SalarySlip).filter(
        SalarySlip.year == today.year, SalarySlip.month == today.month,
        SalarySlip.is_published == True,  # noqa: E712
    ).count()
    open_jobs = db.query(JobOpening).filter(JobOpening.status == "open").count()
    total_candidates = db.query(Candidate).count()

    dept_rows = (
        db.query(EmployeeProfile.department, func.count(EmployeeProfile.id))
        .join(User, User.id == EmployeeProfile.user_id)
        .filter(User.is_active == True, User.role != "admin")  # noqa: E712
        .group_by(EmployeeProfile.department)
        .all()
    )
    dept_dist = [{"department": d or "Unassigned", "count": c} for d, c in dept_rows]

    trend = []
    for i in range(6, -1, -1):
        d = today - timedelta(days=i)
        cnt = db.query(Attendance).filter(
            Attendance.date == d, Attendance.punch_in.isnot(None),
        ).count()
        trend.append({"date": d.isoformat(), "present": cnt})

    role_rows = (
        db.query(User.role, func.count(User.id))
        .filter(User.is_active == True, User.role != "admin", User.is_system == False)  # noqa: E712
        .group_by(User.role)
        .all()
    )
    role_dist = [{"role": r, "count": c} for r, c in role_rows]

    month_att = db.query(Attendance).filter(
        Attendance.date >= month_start,
        Attendance.punch_in.isnot(None), Attendance.punch_out.isnot(None),
    ).all()
    avg_hours = 0.0
    if month_att:
        total_sec = sum(
            (r.punch_out - r.punch_in).total_seconds()
            for r in month_att if r.punch_in and r.punch_out
        )
        avg_hours = round(total_sec / len(month_att) / 3600, 2)

    claims_by_status = {
        s: db.query(Reimbursement).filter(Reimbursement.status == s).count()
        for s in ("submitted", "approved", "paid", "rejected")
    }

    return {
        "headcount": total_employees,
        "on_hold": on_hold,
        "on_notice": on_notice,
        "present_today": present_today,
        "on_leave_today": on_leave_today,
        "absent_today": absent_today,
        "attendance_rate": round((present_today / total_employees * 100), 1) if total_employees else 0,
        "pending_leaves": pending_leaves,
        "pending_claims": pending_claims,
        "pending_resignations": pending_resignations,
        "new_hires_this_month": new_hires,
        "open_it_tickets": open_tickets,
        "salary_published_this_month": salary_published,
        "open_jobs": open_jobs,
        "total_candidates": total_candidates,
        "avg_hours_this_month": avg_hours,
        "dept_distribution": dept_dist,
        "attendance_trend": trend,
        "role_distribution": role_dist,
        "claims_by_status": claims_by_status,
    }


# ── EMPLOYEE MANAGEMENT ──────────────────────────────────────────────────

def list_employees(
    db: Session,
    search: Optional[str] = None,
    department: Optional[str] = None,
    role: Optional[str] = None,
    status: Optional[str] = None,
) -> list:
    q = db.query(User).filter(User.is_system == False, User.role != "admin")  # noqa: E712
    if search:
        like = f"%{search}%"
        q = q.filter(or_(
            User.first_name.ilike(like),
            User.last_name.ilike(like),
            User.email.ilike(like),
        ))
    if role:
        q = q.filter(User.role == role)
    if status == "active":
        q = q.filter(User.account_status == "active")
    elif status == "on_hold":
        q = q.filter(User.account_status == "on_hold")
    elif status == "notice_period":
        q = q.filter(User.account_status == "notice_period")

    users = q.order_by(User.first_name).all()
    result = []
    for u in users:
        profile = u.profile
        if department and (not profile or profile.department != department):
            continue
        result.append({
            "id": u.id,
            "employee_id": u.employee_id,
            "email": u.email,
            "first_name": u.first_name,
            "last_name": u.last_name,
            "role": u.role,
            "is_active": u.is_active,
            "account_status": u.account_status,
            "created_at": u.created_at.isoformat() if u.created_at else None,
            "department": profile.department if profile else None,
            "designation": profile.designation if profile else None,
            "phone": profile.phone if profile else None,
            "photo_url": profile.photo_url if profile else None,
            "date_of_birth": profile.date_of_birth.isoformat() if profile and profile.date_of_birth else None,
            "date_of_joining": getattr(profile, "date_of_joining", None) if profile else None,
            "work_location": getattr(profile, "work_location", None) if profile else None,
        })
    return result


def get_employee(user_id: int, db: Session) -> dict:
    u = db.query(User).filter(User.id == user_id).first()
    if not u:
        raise HTTPException(status_code=404, detail="Employee not found")
    p = u.profile
    return {
        "id": u.id,
        "employee_id": u.employee_id,
        "email": u.email,
        "first_name": u.first_name,
        "last_name": u.last_name,
        "role": u.role,
        "account_status": u.account_status,
        "is_active": u.is_active,
        "created_at": u.created_at.isoformat() if u.created_at else None,
        "department": p.department if p else None,
        "designation": p.designation if p else None,
        "phone": p.phone if p else None,
        "photo_url": p.photo_url if p else None,
        "date_of_birth": p.date_of_birth.isoformat() if p and p.date_of_birth else None,
        "date_of_joining": getattr(p, "date_of_joining", None) if p else None,
        "work_location": getattr(p, "work_location", None) if p else None,
        "personal_address_line1": p.personal_address_line1 if p else None,
        "personal_city": p.personal_city if p else None,
        "personal_state": p.personal_state if p else None,
        "bank_name": p.bank_name if p else None,
        "account_number": p.account_number if p else None,
        "ifsc_code": p.ifsc_code if p else None,
        "manager_id": p.manager_id if p else None,
    }


def update_employee(
    user_id: int,
    current_user: User,
    data: dict,
    db: Session,
) -> dict:
    from app.core.permissions import validate_role_assignment, SUPER_ADMIN_ROLES
    u = db.query(User).filter(User.id == user_id).first()
    if not u:
        raise HTTPException(status_code=404, detail="Employee not found")
    # HR accounts (including one's own) are managed by admin/product owner only.
    if u.role == "hr" and current_user.role not in SUPER_ADMIN_ROLES:
        raise HTTPException(
            status_code=403,
            detail="HR account details are managed by an Admin or Product Owner.",
        )
    if data.get("employee_id") is not None:
        # Employee ID is more sensitive than a name/department edit (it's a
        # login credential) — only Admin/Product Owner may change it.
        if current_user.role not in SUPER_ADMIN_ROLES:
            raise HTTPException(
                status_code=403,
                detail="Only an Admin or Product Owner can change the Employee ID.",
            )
        new_id = data["employee_id"].strip().upper()
        if not new_id:
            raise HTTPException(status_code=400, detail="Employee ID cannot be empty.")
        clash = db.query(User).filter(User.employee_id == new_id, User.id != user_id).first()
        if clash:
            raise HTTPException(status_code=400, detail=f"Employee ID {new_id} is already in use.")
        u.employee_id = new_id
    if data.get("first_name") is not None:
        u.first_name = data["first_name"]
    if data.get("last_name") is not None:
        u.last_name = data["last_name"]
    # The edit form echoes the current role back on every save; only treat a
    # different value as a role assignment.
    if data.get("role") is not None and data["role"] != u.role:
        validate_role_assignment(current_user, data["role"])
        u.role = data["role"]

    p = u.profile
    if not p:
        p = EmployeeProfile(user_id=user_id)
        db.add(p)
    for field in ("department", "designation", "phone"):
        if data.get(field) is not None:
            setattr(p, field, data[field])
    if data.get("date_of_birth") is not None:
        try:
            p.date_of_birth = date.fromisoformat(data["date_of_birth"])
        except ValueError:
            pass
    # HR manages joining dates through this endpoint (already gated to
    # hr/product_owner); self-service edits stay blocked in profile_service.
    if data.get("date_of_joining") is not None:
        p.date_of_joining = data["date_of_joining"] or None
    if data.get("manager_id") is not None:
        p.manager_id = data["manager_id"]
    if data.get("work_location") is not None:
        loc = data["work_location"] or None
        if loc and loc not in WORK_LOCATIONS:
            raise HTTPException(status_code=400, detail=f"Work location must be one of: {', '.join(WORK_LOCATIONS)}")
        p.work_location = loc
    db.commit()
    return {"status": "updated"}


def toggle_hold(user_id: int, db: Session) -> dict:
    u = db.query(User).filter(User.id == user_id).first()
    if not u:
        raise HTTPException(status_code=404, detail="Employee not found")
    if u.is_system:
        raise HTTPException(status_code=400, detail="Cannot hold system accounts")
    if u.account_status == "on_hold":
        u.account_status = "active"
        u.is_active = True
        msg = "Account activated"
    else:
        u.account_status = "on_hold"
        u.is_active = False
        msg = "Account placed on hold"
    db.commit()
    return {"status": msg, "account_status": u.account_status}


# ── LEAVE MANAGEMENT (HR VIEW) ────────────────────────────────────────────

def list_hr_leaves(status: Optional[str], db: Session) -> list:
    q = db.query(Leave)
    if status:
        q = q.filter(Leave.status == status)
    leaves = q.order_by(Leave.id.desc()).all()
    result = []
    for lv in leaves:
        u = lv.user
        result.append({
            "id": lv.id,
            "user_id": lv.user_id,
            "employee_name": f"{u.first_name} {u.last_name}" if u else "Unknown",
            "employee_email": u.email if u else None,
            "leave_type": lv.leave_type,
            "start_date": lv.start_date.isoformat(),
            "end_date": lv.end_date.isoformat(),
            "reason": lv.reason,
            "document_url": getattr(lv, "document_url", None),
            "status": lv.status,
            "days": lv.working_days if lv.working_days else (lv.end_date - lv.start_date).days + 1,
        })
    return result


def _notify_pm_of_final_decision(lv: Leave, status: str, decided_by: User, db: Session) -> None:
    """Tell the employee's PM (if one exists in their reporting chain) once
    HR/Admin gives the final call — whether or not the PM was the one who
    forwarded it, they should know how it landed."""
    from app.core.email import send_email, leave_final_decision_to_pm_html
    from app.services.notification_service import push as push_notif
    from app.services.leave_service import find_manager_and_pm

    employee = lv.user
    if not employee:
        return
    _, pm = find_manager_and_pm(employee.id, db)
    if not pm or pm.id == decided_by.id:
        return
    employee_name = f"{employee.first_name} {employee.last_name}"
    days = lv.working_days if lv.working_days else (lv.end_date - lv.start_date).days + 1
    decided_by_role = "Admin" if decided_by.role == "admin" else "HR"
    push_notif(
        db, pm.id,
        title=f"Leave {status.title()} — {employee_name}",
        body=f"{employee_name}'s {lv.leave_type} leave has been {status} by {decided_by_role}.",
        notif_type="leave", related_id=lv.id,
    )
    db.commit()
    if pm.email:
        send_email(
            pm.email,
            f"Leave {status.title()} — {employee_name}",
            leave_final_decision_to_pm_html(
                pm.first_name, employee_name, lv.leave_type,
                lv.start_date.isoformat(), lv.end_date.isoformat(), days, status, decided_by_role,
            ),
        )


def approve_leave(leave_id: int, current_user: User, db: Session) -> dict:
    from app.core.email import send_email, leave_status_email_html
    from app.services.notification_service import push as push_notif
    lv = db.query(Leave).filter(Leave.id == leave_id).first()
    if not lv:
        raise HTTPException(status_code=404, detail="Leave not found")
    if lv.status not in ("pending", "pm_approved"):
        raise HTTPException(status_code=400, detail=f"Leave is already {lv.status}")
    lv.status = "approved"
    employee = lv.user
    if employee:
        days = lv.working_days if lv.working_days else (lv.end_date - lv.start_date).days + 1
        push_notif(
            db, employee.id,
            title="Leave Approved ✓",
            body=f"Your {lv.leave_type} leave ({days} day{'s' if days != 1 else ''}) from {lv.start_date} to {lv.end_date} has been approved.",
            notif_type="leave",
            related_id=lv.id,
        )
        db.commit()
        send_email(
            employee.email,
            "Your Leave Request Has Been Approved",
            leave_status_email_html(
                employee.first_name, lv.leave_type,
                lv.start_date.isoformat(), lv.end_date.isoformat(),
                days, "approved",
            ),
        )
    else:
        db.commit()
    _notify_pm_of_final_decision(lv, "approved", current_user, db)
    return {"status": "approved"}


def reject_leave(leave_id: int, current_user: User, db: Session) -> dict:
    from app.core.email import send_email, leave_status_email_html
    from app.services.notification_service import push as push_notif
    lv = db.query(Leave).filter(Leave.id == leave_id).first()
    if not lv:
        raise HTTPException(status_code=404, detail="Leave not found")
    if lv.status not in ("pending", "pm_approved"):
        raise HTTPException(status_code=400, detail=f"Leave is already {lv.status}")
    days = lv.working_days if lv.working_days else (lv.end_date - lv.start_date).days + 1
    lv.status = "rejected"
    employee = lv.user
    if employee:
        push_notif(
            db, employee.id,
            title="Leave Rejected",
            body=f"Your {lv.leave_type} leave ({days} day{'s' if days != 1 else ''}) from {lv.start_date} to {lv.end_date} has been rejected.",
            notif_type="leave",
            related_id=lv.id,
        )
    db.commit()
    restore_leave_balance(lv, db)
    if employee:
        send_email(
            employee.email,
            "Your Leave Request Has Been Rejected",
            leave_status_email_html(
                employee.first_name, lv.leave_type,
                lv.start_date.isoformat(), lv.end_date.isoformat(),
                days, "rejected",
            ),
        )
    _notify_pm_of_final_decision(lv, "rejected", current_user, db)
    return {"status": "rejected"}


def list_leave_balances(year: int, db: Session) -> list:
    employees = db.query(User).filter(
        User.is_system == False, User.role != "admin", User.is_active == True,  # noqa: E712
    ).order_by(User.first_name).all()
    return [
        {
            "user_id": emp.id,
            "employee_name": f"{emp.first_name} {emp.last_name}",
            "email": emp.email,
            "role": emp.role,
            **balance_dict(get_or_create_balance(emp, year, db)),
        }
        for emp in employees
    ]


def get_employee_leave_balance(user_id: int, year: int, db: Session) -> dict:
    emp = db.query(User).filter(User.id == user_id).first()
    if not emp:
        raise HTTPException(status_code=404, detail="Employee not found")
    bal = get_or_create_balance(emp, year, db)
    return {"user_id": emp.id, "employee_name": f"{emp.first_name} {emp.last_name}", **balance_dict(bal)}


def carry_forward_leave_balances(year: int, db: Session) -> dict:
    """Materialize `year`'s leave balance for every active employee, applying
    carry-forward of unused earned leave from `year - 1` where applicable.

    Idempotent: an employee whose `year` balance already exists is left
    untouched (carry-forward is only ever computed once, at the moment the
    balance row is first created)."""
    if year > date.today().year:
        raise HTTPException(status_code=400, detail="Cannot carry forward into a year that hasn't started yet.")

    employees = db.query(User).filter(
        User.is_system == False, User.role != "admin", User.is_active == True,  # noqa: E712
    ).all()

    newly_created = 0
    already_existed = 0
    total_days_carried = 0
    details = []

    for emp in employees:
        existing = db.query(LeaveBalance).filter(
            LeaveBalance.user_id == emp.id, LeaveBalance.year == year,
        ).first()
        balance = get_or_create_balance(emp, year, db)
        carried = getattr(balance, "paid_carry_forward", 0) or 0
        if existing:
            already_existed += 1
        else:
            newly_created += 1
            total_days_carried += carried
            if carried > 0:
                details.append({
                    "user_id": emp.id,
                    "employee_name": f"{emp.first_name} {emp.last_name}",
                    "days_carried_forward": carried,
                })

    return {
        "year": year,
        "source_year": year - 1,
        "employees_checked": len(employees),
        "balances_created": newly_created,
        "balances_already_existed": already_existed,
        "total_days_carried_forward": total_days_carried,
        "details": details,
    }


def adjust_leave_balance(user_id: int, year: int, leave_type: str, field: str, value: int, db: Session) -> dict:
    emp = db.query(User).filter(User.id == user_id).first()
    if not emp:
        raise HTTPException(status_code=404, detail="Employee not found")
    bal = get_or_create_balance(emp, year, db)
    field_name = f"{leave_type}_{field}"
    if not hasattr(bal, field_name):
        raise HTTPException(status_code=400, detail=f"Invalid field: {field_name}")
    setattr(bal, field_name, max(0, value))
    db.commit()
    return balance_dict(bal)


# ── CLAIMS ────────────────────────────────────────────────────────────────

def list_hr_claims(status: Optional[str], db: Session) -> list:
    q = db.query(Reimbursement)
    if status:
        q = q.filter(Reimbursement.status == status)
    claims = q.order_by(Reimbursement.submitted_at.desc()).all()
    result = []
    for c in claims:
        u = c.user
        result.append({
            "id": c.id,
            "user_id": c.user_id,
            "employee_name": f"{u.first_name} {u.last_name}" if u else "Unknown",
            "employee_email": u.email if u else None,
            "claim_type": c.claim_type,
            "amount": c.amount,
            "claim_date": c.claim_date.isoformat(),
            "description": c.description,
            "bill_url": c.bill_url,
            "status": c.status,
            "submitted_at": c.submitted_at.isoformat() if c.submitted_at else None,
        })
    return result


def update_claim_status(claim_id: int, status: str, db: Session) -> dict:
    from app.core.email import send_email, claim_status_email_html
    valid = {"submitted", "approved", "paid", "rejected"}
    if status not in valid:
        raise HTTPException(status_code=400, detail="Invalid status")
    c = db.query(Reimbursement).filter(Reimbursement.id == claim_id).first()
    if not c:
        raise HTTPException(status_code=404, detail="Claim not found")
    c.status = status
    db.commit()
    employee = c.user
    if employee:
        send_email(
            employee.email,
            f"Reimbursement Claim Update — {c.claim_type.replace('_', ' ').title()}",
            claim_status_email_html(employee.first_name, c.claim_type, float(c.amount), status),
        )
    return {"status": status}


# ── EXIT / RESIGNATION ────────────────────────────────────────────────────
# See app/services/resignation_service.py for the full PM/HR/Admin workflow.


# ── ATTENDANCE (HR VIEW) ──────────────────────────────────────────────────

def get_daily_attendance(db: Session, date_str: str) -> list:
    _IST = timezone(timedelta(hours=5, minutes=30))
    try:
        target = date.fromisoformat(date_str)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid date format. Use YYYY-MM-DD")

    employees = (
        db.query(User, EmployeeProfile)
        .outerjoin(EmployeeProfile, User.id == EmployeeProfile.user_id)
        .filter(User.is_active == True, User.is_system == False)  # noqa: E712
        .filter(User.role.notin_(['admin', 'product_owner']))
        .order_by(User.first_name)
        .all()
    )

    # Load attendance records for this date
    att_map: dict[int, Attendance] = {}
    if employees:
        user_ids = [u.id for u, _ in employees]
        records = db.query(Attendance).filter(
            Attendance.user_id.in_(user_ids),
            Attendance.date == target,
        ).all()
        att_map = {r.user_id: r for r in records}

    # Load comment counts for attendance records
    from sqlalchemy import func as _func
    from app.models.attendance_comment import AttendanceComment
    comment_counts: dict[int, int] = {}
    att_ids = [r.id for r in att_map.values()]
    if att_ids:
        rows = (
            db.query(AttendanceComment.attendance_id, _func.count(AttendanceComment.id))
            .filter(AttendanceComment.attendance_id.in_(att_ids))
            .group_by(AttendanceComment.attendance_id)
            .all()
        )
        comment_counts = {att_id: cnt for att_id, cnt in rows}

    from app.schemas.attendance import AttendanceResponse

    result = []
    for u, profile in employees:
        att = att_map.get(u.id)
        if att:
            # A self-punched day (present/partial/still in progress) counts as
            # present for HR's view even without an explicit HR mark — only
            # "not marked" should mean nobody showed up and HR hasn't acted.
            derived = AttendanceResponse.model_validate(att).status
            display_status = "absent" if derived == "absent" else "not_marked" if derived == "not_marked" else "present"
        else:
            display_status = "not_marked"
        result.append({
            "user_id": u.id,
            "employee_name": f"{u.first_name} {u.last_name}",
            "department": profile.department if profile else None,
            "designation": profile.designation if profile else None,
            "status": display_status,
            "attendance_id": att.id if att else None,
            "comments_count": comment_counts.get(att.id, 0) if att else 0,
            "punch_in": att.punch_in.isoformat() if att and att.punch_in else None,
            "punch_out": att.punch_out.isoformat() if att and att.punch_out else None,
        })
    return result


def _standard_shift_utc(target: date) -> tuple[datetime, datetime]:
    """The standard workday HR applies when marking someone present without
    a real punch: 10:30 AM – 7:30 PM IST (9h)."""
    ist = timezone(timedelta(hours=5, minutes=30))
    punch_in = datetime(target.year, target.month, target.day, 10, 30, tzinfo=ist)
    punch_out = datetime(target.year, target.month, target.day, 19, 30, tzinfo=ist)
    return punch_in.astimezone(timezone.utc), punch_out.astimezone(timezone.utc)


def mark_attendance(db: Session, user_id: int, date_str: str, status: str, work_mode: str | None = None) -> dict:
    if status not in ('present', 'absent'):
        raise HTTPException(status_code=400, detail="Status must be 'present' or 'absent'")
    try:
        target = date.fromisoformat(date_str)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid date format. Use YYYY-MM-DD")

    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="Employee not found")

    att = db.query(Attendance).filter(
        Attendance.user_id == user_id,
        Attendance.date == target,
    ).first()

    if att:
        att.hr_status = status
        if status == 'present':
            if work_mode:
                att.work_mode = work_mode
            # Only backfill the standard shift if there's no real punch on
            # record — never overwrite an employee's actual punch-in/out.
            if not att.punch_in:
                att.punch_in, att.punch_out = _standard_shift_utc(target)
        elif att.punch_in and not att.ip_address:
            # Flipped back to absent — clear a previously HR-auto-filled
            # shift (no ip_address means it was never a real punch) so the
            # day doesn't keep showing hours worked.
            att.punch_in = None
            att.punch_out = None
    else:
        att = Attendance(
            user_id=user_id,
            date=target,
            hr_status=status,
            total_worked_seconds=0,
            work_mode=work_mode if status == 'present' else None,
        )
        if status == 'present':
            att.punch_in, att.punch_out = _standard_shift_utc(target)
        db.add(att)

    att.total_worked_seconds = (
        max(0, int((att.punch_out - att.punch_in).total_seconds()))
        if att.punch_in and att.punch_out else 0
    )

    db.commit()
    return {"user_id": user_id, "date": date_str, "status": status, "work_mode": work_mode}


def _combine_ist_to_utc(target: date, hhmm: str) -> datetime:
    """Parse an "HH:MM" string as IST wall-clock time on `target` and return it in UTC."""
    try:
        hh, mm = hhmm.split(':')
        hh, mm = int(hh), int(mm)
        assert 0 <= hh <= 23 and 0 <= mm <= 59
    except (ValueError, AssertionError, AttributeError):
        raise HTTPException(status_code=400, detail="Time must be in HH:MM format")
    ist = timezone(timedelta(hours=5, minutes=30))
    return datetime(target.year, target.month, target.day, hh, mm, tzinfo=ist).astimezone(timezone.utc)


def set_attendance_times(
    db: Session,
    user_id: int,
    date_str: str,
    punch_in_hhmm: str | None,
    punch_out_hhmm: str | None,
    editor: User,
) -> dict:
    """HR override to correct/backfill an employee's actual clock-in and clock-out
    time — e.g. when they forgot to punch out. Overrides any earlier
    present/absent flag so the derived status reflects these real times."""
    try:
        target = date.fromisoformat(date_str)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid date format. Use YYYY-MM-DD")

    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="Employee not found")

    att = db.query(Attendance).filter(
        Attendance.user_id == user_id,
        Attendance.date == target,
    ).first()
    if not att:
        att = Attendance(user_id=user_id, date=target, total_worked_seconds=0)
        db.add(att)
        db.flush()

    new_punch_in = _combine_ist_to_utc(target, punch_in_hhmm) if punch_in_hhmm else None
    new_punch_out = _combine_ist_to_utc(target, punch_out_hhmm) if punch_out_hhmm else None
    if new_punch_in and new_punch_out and new_punch_out <= new_punch_in:
        raise HTTPException(status_code=400, detail="Clock-out time must be after clock-in time")

    att.punch_in = new_punch_in
    att.punch_out = new_punch_out
    att.hr_status = None  # let the real times drive status instead of a stale present/absent flag
    att.total_worked_seconds = (
        max(0, int((att.punch_out - att.punch_in).total_seconds()))
        if att.punch_in and att.punch_out else 0
    )

    from app.models.attendance_comment import AttendanceComment
    db.flush()
    db.add(AttendanceComment(
        attendance_id=att.id,
        user_id=editor.id,
        comment=(
            f"Clock-in/out manually set to {punch_in_hhmm or '—'} / {punch_out_hhmm or '—'} "
            f"by {editor.first_name} {editor.last_name} (HR)."
        ),
    ))
    db.commit()
    return {"user_id": user_id, "date": date_str, "punch_in": punch_in_hhmm, "punch_out": punch_out_hhmm}


_LEAVE_TYPE_LABELS = {
    "sick": "Sick Leave",
    "office_tour": "Tour",
    "maternity": "Maternity Leave",
    "paternity": "Paternity Leave",
    "lop": "LOP",
    "work_from_home": "WFH",
}

_EXPORT_STATUS_FILL = {
    "Present": "E2F0D9",
    "WFH": "DDEBF7",
    "Holiday": "FCE4D6",
    "W/O": "F2F2F2",
    "Absent": "FFC7CE",
}


def _ordinal(n: int) -> str:
    if 11 <= n % 100 <= 13:
        suffix = "th"
    else:
        suffix = {1: "st", 2: "nd", 3: "rd"}.get(n % 10, "th")
    return f"{n}{suffix}"


def export_monthly_attendance_report(year: int, month: int, db: Session):
    """
    Build a Sr.No / Employee ID / Name x day-of-month attendance grid as an
    .xlsx workbook, matching the legacy manual tracker format. Returns a
    BytesIO ready to stream.
    """
    import calendar
    from io import BytesIO
    from openpyxl import Workbook
    from openpyxl.styles import Font, Alignment, PatternFill, Border, Side
    from openpyxl.utils import get_column_letter
    from app.models.leave import Leave
    from app.models.holiday import Holiday
    from app.schemas.attendance import AttendanceResponse

    first_day = date(year, month, 1)
    days_in_month = calendar.monthrange(year, month)[1]
    last_day = date(year, month, days_in_month)

    employees = (
        db.query(User)
        .filter(User.is_system == False, User.role != "admin")  # noqa: E712
        .order_by(User.employee_id)
        .all()
    )
    user_ids = [u.id for u in employees]

    holiday_dates = {
        h.date for h in db.query(Holiday).filter(Holiday.year == year).all()
    }

    att_map = {
        (a.user_id, a.date.isoformat()): a
        for a in db.query(Attendance).filter(
            Attendance.user_id.in_(user_ids),
            Attendance.date >= first_day, Attendance.date <= last_day,
        )
    }

    leave_map: dict[tuple[int, str], str] = {}
    for lv in db.query(Leave).filter(
        Leave.user_id.in_(user_ids), Leave.status == "approved",
        Leave.start_date <= last_day, Leave.end_date >= first_day,
    ):
        d = max(lv.start_date, first_day)
        end = min(lv.end_date, last_day)
        while d <= end:
            if d.weekday() < 5:
                leave_map[(lv.user_id, d.isoformat())] = lv.leave_type
            d += timedelta(days=1)

    def day_status(user_id: int, d: date) -> str:
        iso = d.isoformat()
        if iso in holiday_dates:
            return "Holiday"
        if d.weekday() >= 5:
            return "W/O"
        if (user_id, iso) in leave_map:
            return _LEAVE_TYPE_LABELS.get(leave_map[(user_id, iso)], "Leave")
        att = att_map.get((user_id, iso))
        if att:
            status = AttendanceResponse.model_validate(att).status
            if status == "absent":
                return "Absent"
            if status in ("present", "partial", "in_progress"):
                return "WFH" if att.work_mode == "wfh" else "Present"
        return ""

    wb = Workbook()
    ws = wb.active
    ws.title = f"{calendar.month_name[month]} {year}"[:31]

    bold = Font(bold=True)
    center = Alignment(horizontal="center", vertical="center")
    thin = Side(style="thin", color="DDDDDD")
    border = Border(left=thin, right=thin, top=thin, bottom=thin)
    header_fill = PatternFill("solid", fgColor="DDEBF7")

    def style_header(cell):
        cell.font = bold
        cell.alignment = center
        cell.fill = header_fill
        cell.border = border

    ws.merge_cells("A1:A2"); style_header(ws["A1"]); ws["A1"] = "Sr.No"
    ws.merge_cells("B1:B2"); style_header(ws["B1"]); ws["B1"] = "Employee ID"
    ws.merge_cells("C1:C2"); style_header(ws["C1"]); ws["C1"] = "Name"
    ws.column_dimensions["A"].width = 6
    ws.column_dimensions["B"].width = 12
    ws.column_dimensions["C"].width = 22

    for day_num in range(1, days_in_month + 1):
        d = date(year, month, day_num)
        col = 3 + day_num
        c1 = ws.cell(row=1, column=col, value=f"{_ordinal(day_num)} {calendar.month_name[month]}")
        c2 = ws.cell(row=2, column=col, value=d.strftime("%A"))
        style_header(c1)
        style_header(c2)
        ws.column_dimensions[get_column_letter(col)].width = 11

    row_idx = 3
    for sr, u in enumerate(employees, start=1):
        ws.cell(row=row_idx, column=1, value=sr).alignment = center
        ws.cell(row=row_idx, column=2, value=u.employee_id or "").alignment = center
        ws.cell(row=row_idx, column=3, value=f"{u.first_name} {u.last_name}")
        for day_num in range(1, days_in_month + 1):
            d = date(year, month, day_num)
            status = day_status(u.id, d)
            cell = ws.cell(row=row_idx, column=3 + day_num, value=status or None)
            cell.alignment = center
            cell.border = border
            fill = _EXPORT_STATUS_FILL.get(status)
            if fill:
                cell.fill = PatternFill("solid", fgColor=fill)
        row_idx += 1

    ws.freeze_panes = "D3"

    buf = BytesIO()
    wb.save(buf)
    buf.seek(0)
    return buf


def list_all_attendance(
    db: Session,
    from_date: Optional[str] = None,
    to_date: Optional[str] = None,
    user_id: Optional[int] = None,
) -> list:
    _IST = timezone(timedelta(hours=5, minutes=30))
    q = db.query(Attendance)
    if user_id:
        q = q.filter(Attendance.user_id == user_id)
    if from_date:
        try:
            q = q.filter(Attendance.date >= date.fromisoformat(from_date))
        except ValueError:
            pass
    if to_date:
        try:
            q = q.filter(Attendance.date <= date.fromisoformat(to_date))
        except ValueError:
            pass

    records = q.order_by(Attendance.date.desc()).limit(500).all()
    result = []
    for r in records:
        u = db.query(User).filter(User.id == r.user_id).first()
        pi_ist = r.punch_in.astimezone(_IST).strftime("%H:%M") if r.punch_in else None
        po_ist = r.punch_out.astimezone(_IST).strftime("%H:%M") if r.punch_out else None
        hours = None
        if r.punch_in and r.punch_out:
            hours = round((r.punch_out - r.punch_in).total_seconds() / 3600, 2)
        result.append({
            "id": r.id,
            "user_id": r.user_id,
            "employee_name": f"{u.first_name} {u.last_name}" if u else "Unknown",
            "date": r.date.isoformat(),
            "punch_in": pi_ist,
            "punch_out": po_ist,
            "hours": hours,
            "notes": r.notes,
            "location": r.location,
        })
    return result


def correct_attendance(record_id: int, punch_in: Optional[str], punch_out: Optional[str], notes: Optional[str], db: Session) -> dict:
    _IST = timezone(timedelta(hours=5, minutes=30))
    r = db.query(Attendance).filter(Attendance.id == record_id).first()
    if not r:
        raise HTTPException(status_code=404, detail="Attendance record not found")
    if punch_in is not None:
        try:
            dt = datetime.fromisoformat(punch_in)
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=_IST)
            r.punch_in = dt.astimezone(timezone.utc)
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid punch_in format")
    if punch_out is not None:
        try:
            dt = datetime.fromisoformat(punch_out)
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=_IST)
            r.punch_out = dt.astimezone(timezone.utc)
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid punch_out format")
    if notes is not None:
        r.notes = notes
    if r.punch_in is not None and r.punch_out is not None:
        pi = r.punch_in if r.punch_in.tzinfo else r.punch_in.replace(tzinfo=timezone.utc)
        po = r.punch_out if r.punch_out.tzinfo else r.punch_out.replace(tzinfo=timezone.utc)
        r.total_worked_seconds = max(0, int((po - pi).total_seconds()))
    db.commit()
    return {"status": "updated"}


# ── SALARY MANAGEMENT ─────────────────────────────────────────────────────

def _settle_reimbursements(user_id: int, db: Session) -> None:
    now = datetime.now(timezone.utc)
    pending = db.query(Reimbursement).filter(
        Reimbursement.user_id == user_id, Reimbursement.status == "approved",
    ).all()
    for r in pending:
        r.status = "paid"
        r.paid_at = now
    if pending:
        db.commit()


def list_all_slips(year: Optional[int], month: Optional[int], db: Session) -> list:
    q = db.query(SalarySlip)
    if year:
        q = q.filter(SalarySlip.year == year)
    if month:
        q = q.filter(SalarySlip.month == month)
    slips = q.order_by(SalarySlip.year.desc(), SalarySlip.month.desc()).all()
    result = []
    for s in slips:
        u = db.query(User).filter(User.id == s.user_id).first()
        gross = s.basic + s.hra + s.food_allowance + s.lta + s.conveyance + s.special_allowance
        ded = s.provident_fund + s.professional_tax + s.income_tax + s.advance_loan + s.other_deduction
        result.append({
            "id": s.id, "user_id": s.user_id,
            "employee_name": f"{u.first_name} {u.last_name}" if u else "Unknown",
            "month": s.month, "year": s.year,
            "gross": gross, "net": gross - ded,
            "is_published": s.is_published,
            "pdf_url": getattr(s, "pdf_url", None),
            "employee_code": s.employee_code, "pan": s.pan, "aadhar": s.aadhar, "uan": s.uan,
            "basic": s.basic, "hra": s.hra, "food_allowance": s.food_allowance,
            "lta": s.lta, "conveyance": s.conveyance, "special_allowance": s.special_allowance,
            "provident_fund": s.provident_fund, "professional_tax": s.professional_tax,
            "income_tax": s.income_tax, "advance_loan": s.advance_loan,
            "other_deduction": s.other_deduction,
        })
    return result


def publish_slip(slip_id: int, db: Session) -> dict:
    from app.core.email import send_email, salary_published_email_html
    s = db.query(SalarySlip).filter(SalarySlip.id == slip_id).first()
    if not s:
        raise HTTPException(status_code=404, detail="Salary slip not found")
    if s.is_published:
        raise HTTPException(status_code=400, detail="Payslip is already published and cannot be unpublished")
    s.is_published = True
    db.commit()
    employee = db.query(User).filter(User.id == s.user_id).first()
    if employee:
        gross = s.basic + s.hra + s.food_allowance + s.lta + s.conveyance + s.special_allowance
        ded = s.provident_fund + s.professional_tax + s.income_tax + s.advance_loan + s.other_deduction
        months = ["January","February","March","April","May","June","July","August","September","October","November","December"]
        send_email(
            employee.email,
            f"Salary Slip Available — {months[s.month - 1]} {s.year}",
            salary_published_email_html(employee.first_name, months[s.month - 1], s.year, float(gross), float(gross - ded), month_num=s.month),
        )
        _settle_reimbursements(s.user_id, db)
    return {"is_published": s.is_published}


def upload_slip_pdf(slip_id: int, data: bytes, content_type: str, db: Session) -> dict:
    from app.core.storage import upload_file
    from app.core.pdf_parser import validate_payslip_pdf, parse_salary_pdf
    from app.core.email import send_email, salary_slip_pdf_email_html
    slip = db.query(SalarySlip).filter(SalarySlip.id == slip_id).first()
    if not slip:
        raise HTTPException(status_code=404, detail="Salary slip not found")
    if len(data) > 10 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="File too large (max 10 MB)")
    if content_type.lower() != "application/pdf":
        raise HTTPException(status_code=400, detail="Only PDF files are allowed")
    ok, reason = validate_payslip_pdf(data)
    if not ok:
        raise HTTPException(status_code=400, detail=reason)
    object_name = f"salary-slips/{slip.year}/{slip.month}/{slip.user_id}-{_uuid.uuid4().hex[:8]}.pdf"
    url = upload_file(object_name, data, "application/pdf")
    slip.pdf_url = url
    parsed = parse_salary_pdf(data)
    _num_fields = ["basic", "hra", "food_allowance", "lta", "conveyance", "special_allowance",
                   "provident_fund", "professional_tax", "income_tax", "advance_loan", "other_deduction"]
    for f in _num_fields:
        if not getattr(slip, f, 0) and parsed.get(f):
            setattr(slip, f, parsed[f])
    for f in ("employee_code", "pan", "aadhar", "uan"):
        if not getattr(slip, f, None) and parsed.get(f):
            setattr(slip, f, parsed[f])
    db.commit()
    employee = db.query(User).filter(User.id == slip.user_id).first()
    if employee and employee.email:
        month_name = _cal.month_name[slip.month]
        send_email(
            employee.email,
            f"Salary Slip Available — {month_name} {slip.year}",
            salary_slip_pdf_email_html(employee.first_name, month_name, slip.year, month_num=slip.month),
        )
    gross = slip.basic + slip.hra + slip.food_allowance + slip.lta + slip.conveyance + slip.special_allowance
    ded = slip.provident_fund + slip.professional_tax + slip.income_tax + slip.advance_loan + slip.other_deduction
    return {"pdf_url": url, "gross": gross, "net": gross - ded}


def upload_new_slip(
    user_id: int, month: int, year: int,
    file_data: bytes, content_type: str,
    fields: dict,
    db: Session,
) -> dict:
    from app.core.storage import upload_file
    from app.core.pdf_parser import validate_payslip_pdf, parse_salary_pdf
    from app.core.email import send_email, salary_slip_pdf_email_html
    employee = db.query(User).filter(User.id == user_id, User.is_system == False).first()  # noqa: E712
    if not employee:
        raise HTTPException(status_code=404, detail="Employee not found")
    if not 1 <= month <= 12:
        raise HTTPException(status_code=400, detail="Month must be 1–12")
    if len(file_data) > 20 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="File too large (max 20 MB)")
    if content_type.lower() != "application/pdf":
        raise HTTPException(status_code=400, detail="Only PDF files are allowed")
    ok, reason = validate_payslip_pdf(file_data)
    if not ok:
        raise HTTPException(status_code=400, detail=reason)
    parsed = parse_salary_pdf(file_data)

    def _num(form_val, key):
        return form_val if form_val else float(parsed.get(key) or 0)

    def _txt(form_val, key):
        return form_val if form_val else (parsed.get(key) or None)

    final = {
        "employee_code": _txt(fields.get("employee_code", ""), "employee_code"),
        "pan": _txt(fields.get("pan", ""), "pan"),
        "aadhar": _txt(fields.get("aadhar", ""), "aadhar"),
        "uan": _txt(fields.get("uan", ""), "uan"),
        "basic": _num(fields.get("basic", 0), "basic"),
        "hra": _num(fields.get("hra", 0), "hra"),
        "food_allowance": _num(fields.get("food_allowance", 0), "food_allowance"),
        "lta": _num(fields.get("lta", 0), "lta"),
        "conveyance": _num(fields.get("conveyance", 0), "conveyance"),
        "special_allowance": _num(fields.get("special_allowance", 0), "special_allowance"),
        "provident_fund": _num(fields.get("provident_fund", 0), "provident_fund"),
        "professional_tax": _num(fields.get("professional_tax", 0), "professional_tax"),
        "income_tax": _num(fields.get("income_tax", 0), "income_tax"),
        "advance_loan": _num(fields.get("advance_loan", 0), "advance_loan"),
        "other_deduction": _num(fields.get("other_deduction", 0), "other_deduction"),
    }

    slip = db.query(SalarySlip).filter(
        SalarySlip.user_id == user_id, SalarySlip.month == month, SalarySlip.year == year,
    ).first()
    if not slip:
        slip = SalarySlip(user_id=user_id, month=month, year=year, is_published=True)
        db.add(slip)
    for field, value in final.items():
        setattr(slip, field, value)
    object_name = f"salary-slips/{year}/{month}/{user_id}-{_uuid.uuid4().hex[:8]}.pdf"
    url = upload_file(object_name, file_data, "application/pdf")
    slip.pdf_url = url
    slip.is_published = True
    db.commit()
    db.refresh(slip)
    _settle_reimbursements(user_id, db)
    month_name = _cal.month_name[month]
    if employee.email:
        send_email(
            employee.email,
            f"Salary Slip Available — {month_name} {year}",
            salary_slip_pdf_email_html(employee.first_name, month_name, year),
        )
    gross = (final["basic"] + final["hra"] + final["food_allowance"] + final["lta"]
             + final["conveyance"] + final["special_allowance"])
    ded = (final["provident_fund"] + final["professional_tax"] + final["income_tax"]
           + final["advance_loan"] + final["other_deduction"])
    return {
        "id": slip.id, "user_id": user_id,
        "employee_name": f"{employee.first_name} {employee.last_name}",
        "month": month, "year": year, "pdf_url": url,
        "is_published": True, "gross": gross, "net": gross - ded, **final,
    }


def update_slip_details(slip_id: int, fields: dict, db: Session) -> dict:
    slip = db.query(SalarySlip).filter(SalarySlip.id == slip_id).first()
    if not slip:
        raise HTTPException(status_code=404, detail="Salary slip not found")
    for f in ("employee_code", "pan", "aadhar", "uan"):
        if fields.get(f):
            setattr(slip, f, fields[f])
    for f in ("basic", "hra", "food_allowance", "lta", "conveyance", "special_allowance",
              "provident_fund", "professional_tax", "income_tax", "advance_loan", "other_deduction"):
        setattr(slip, f, fields.get(f, 0))
    db.commit()
    gross = (fields.get("basic", 0) + fields.get("hra", 0) + fields.get("food_allowance", 0)
             + fields.get("lta", 0) + fields.get("conveyance", 0) + fields.get("special_allowance", 0))
    net = gross - (fields.get("provident_fund", 0) + fields.get("professional_tax", 0)
                   + fields.get("income_tax", 0) + fields.get("advance_loan", 0)
                   + fields.get("other_deduction", 0))
    return {"id": slip_id, "gross": gross, "net": net}


def delete_salary_slip(slip_id: int, db: Session) -> None:
    from app.core.storage import delete_file
    from app.core.config import settings
    slip = db.query(SalarySlip).filter(SalarySlip.id == slip_id).first()
    if not slip:
        raise HTTPException(status_code=404, detail="Salary slip not found")
    if slip.pdf_url:
        prefix = f"/minio/{settings.MINIO_BUCKET}/"
        if slip.pdf_url.startswith(prefix):
            delete_file(slip.pdf_url[len(prefix):])
    db.delete(slip)
    db.commit()


# ── RECRUITMENT ───────────────────────────────────────────────────────────

def list_jobs(db: Session) -> list:
    jobs = db.query(JobOpening).order_by(JobOpening.created_at.desc()).all()
    return [{
        "id": j.id, "title": j.title, "department": j.department,
        "location": j.location, "job_type": j.job_type, "status": j.status,
        "positions": j.positions, "description": j.description, "requirements": j.requirements,
        "created_at": j.created_at.isoformat() if j.created_at else None,
        "candidate_count": len(j.candidates),
    } for j in jobs]


def create_job(data: dict, db: Session) -> dict:
    job = JobOpening(**data)
    db.add(job)
    db.commit()
    db.refresh(job)
    return {"id": job.id, "title": job.title, "status": job.status}


def update_job(job_id: int, data: dict, db: Session) -> dict:
    job = db.query(JobOpening).filter(JobOpening.id == job_id).first()
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    for field, value in data.items():
        setattr(job, field, value)
    db.commit()
    return {"status": "updated"}


def delete_job(job_id: int, db: Session) -> dict:
    job = db.query(JobOpening).filter(JobOpening.id == job_id).first()
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    db.delete(job)
    db.commit()
    return {"status": "deleted"}


CANDIDATE_STAGES = ("cv", "telephonic", "technical", "hr", "selected")
_STAGE_LABELS = {
    "cv": "CV Uploaded", "telephonic": "Telephonic Interview",
    "technical": "Technical Interview", "hr": "HR Interview", "selected": "Selected",
}


def _log_history(candidate_id: int, text: str, db: Session) -> None:
    db.add(CandidateHistory(candidate_id=candidate_id, text=text))


def _candidate_dict(c: Candidate) -> dict:
    return {
        "id": c.id, "job_opening_id": c.job_opening_id,
        "job_title": c.job_opening.title if c.job_opening else None,
        "name": c.name, "email": c.email, "phone": c.phone,
        "position": getattr(c, "position", None),
        "resume_url": c.resume_url, "status": c.status, "source": c.source,
        "interviewer": {
            "id": c.interviewer.id, "name": f"{c.interviewer.first_name} {c.interviewer.last_name}",
            "department": c.interviewer.profile.department if c.interviewer.profile else None,
        } if c.interviewer else None,
        "interview_date": c.interview_date,
        "offer_letter_released": getattr(c, "offer_letter_released", False),
        "offer_letter_url": c.offer_letter_url,
        "offer_ctc": c.offer_ctc,
        "offer_manager": c.offer_manager,
        "expected_joining_date": getattr(c, "expected_joining_date", None),
        "rejection_rating": c.rejection_rating,
        "notes": c.notes,
        "applied_at": c.applied_at.isoformat() if c.applied_at else None,
        "history": [
            {"id": h.id, "text": h.text, "created_at": h.created_at.isoformat() if h.created_at else None}
            for h in c.history
        ],
    }


def list_candidates(job_id: Optional[int], status: Optional[str], db: Session) -> list:
    q = db.query(Candidate)
    if job_id:
        q = q.filter(Candidate.job_opening_id == job_id)
    if status:
        q = q.filter(Candidate.status == status)
    return [_candidate_dict(c) for c in q.order_by(Candidate.applied_at.desc()).all()]


def get_candidate(candidate_id: int, db: Session) -> dict:
    c = db.query(Candidate).filter(Candidate.id == candidate_id).first()
    if not c:
        raise HTTPException(status_code=404, detail="Candidate not found")
    return _candidate_dict(c)


def create_candidate(data: dict, db: Session) -> dict:
    c = Candidate(**data)
    db.add(c)
    db.commit()
    db.refresh(c)
    _log_history(c.id, "CV uploaded by HR.", db)
    db.commit()
    return {"id": c.id, "name": c.name, "status": c.status}


def update_candidate(candidate_id: int, data: dict, db: Session) -> dict:
    c = db.query(Candidate).filter(Candidate.id == candidate_id).first()
    if not c:
        raise HTTPException(status_code=404, detail="Candidate not found")
    for field, value in data.items():
        setattr(c, field, value)
    db.commit()
    return {"status": "updated"}


def delete_candidate(candidate_id: int, db: Session) -> dict:
    c = db.query(Candidate).filter(Candidate.id == candidate_id).first()
    if not c:
        raise HTTPException(status_code=404, detail="Candidate not found")
    db.delete(c)
    db.commit()
    return {"status": "deleted"}


def upload_candidate_cv(candidate_id: int, file_data: bytes, db: Session) -> dict:
    from app.core.storage import upload_file
    from app.core.permissions import validate_document_upload
    c = db.query(Candidate).filter(Candidate.id == candidate_id).first()
    if not c:
        raise HTTPException(status_code=404, detail="Candidate not found")
    if len(file_data) > 10 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="File too large (max 10 MB)")
    ext = validate_document_upload(file_data, {"pdf", "jpeg", "png"})
    ct = "application/pdf" if ext == "pdf" else ("image/jpeg" if ext == "jpg" else "image/png")
    object_name = f"cvs/{candidate_id}-{_uuid.uuid4().hex[:8]}.{ext}"
    url = upload_file(object_name, file_data, ct)
    c.resume_url = url
    db.commit()
    return {"resume_url": url}


def assign_interviewer(candidate_id: int, interviewer_id: Optional[int], interview_date: Optional[str], db: Session) -> dict:
    from app.core.email import send_email, plain_email_html
    from app.services.notification_service import push as push_notif

    c = db.query(Candidate).filter(Candidate.id == candidate_id).first()
    if not c:
        raise HTTPException(status_code=404, detail="Candidate not found")
    if interviewer_id is None:
        c.interviewer_id = None
        c.interview_date = None
        _log_history(c.id, "Interviewer unassigned.", db)
        db.commit()
        return _candidate_dict(c)

    if not interview_date:
        raise HTTPException(status_code=400, detail="An interview date is required to assign an interviewer.")
    interviewer = db.query(User).filter(User.id == interviewer_id).first()
    if not interviewer:
        raise HTTPException(status_code=404, detail="Employee not found")
    c.interviewer_id = interviewer_id
    c.interview_date = interview_date
    dept = interviewer.profile.department if interviewer.profile else None
    _log_history(
        c.id,
        f"Assigned Technical Interviewer: {interviewer.first_name} {interviewer.last_name}"
        + (f" ({dept})" if dept else "") + f" — Interview scheduled {interview_date}.",
        db,
    )
    db.commit()

    title = f"Interview Scheduled — {c.name}"
    body = (
        f"You've been assigned as the technical interviewer for {c.name} ({c.position or 'candidate'}). "
        f"The interview is scheduled for {interview_date}. Please coordinate with HR for the time/venue."
    )
    push_notif(db, interviewer.id, title=title, body=body, notif_type="recruitment", related_id=c.id)
    db.commit()
    if interviewer.email:
        send_email(interviewer.email, title, plain_email_html(title, body))
    return _candidate_dict(c)


def transition_candidate(candidate_id: int, to_status: str, email_to: str, email_subject: str, email_body: str, db: Session) -> dict:
    from app.core.email import send_email, plain_email_html

    if to_status not in CANDIDATE_STAGES:
        raise HTTPException(status_code=400, detail=f"Stage must be one of: {', '.join(CANDIDATE_STAGES)}")
    c = db.query(Candidate).filter(Candidate.id == candidate_id).first()
    if not c:
        raise HTTPException(status_code=404, detail="Candidate not found")
    if c.status == "telephonic" and to_status == "technical" and not c.interviewer_id:
        raise HTTPException(status_code=400, detail="Assign a technical interviewer before moving this candidate forward.")

    c.status = to_status
    interviewer_note = ""
    if to_status == "technical" and c.interviewer:
        dept = c.interviewer.profile.department if c.interviewer.profile else None
        interviewer_note = f" — Interviewer: {c.interviewer.first_name} {c.interviewer.last_name}" + (f" ({dept})" if dept else "")
    _log_history(c.id, f"Moved to {_STAGE_LABELS[to_status]}{interviewer_note}.", db)
    db.commit()

    if email_to:
        send_email(email_to, email_subject, plain_email_html(email_subject, email_body))
    return _candidate_dict(c)


def reject_candidate(candidate_id: int, rating: int, comment: str, email_to: str, email_subject: str, email_body: str, db: Session) -> dict:
    from app.core.email import send_email, plain_email_html

    c = db.query(Candidate).filter(Candidate.id == candidate_id).first()
    if not c:
        raise HTTPException(status_code=404, detail="Candidate not found")
    if not comment or not comment.strip():
        raise HTTPException(status_code=400, detail="A reason / interview note is required to reject a candidate.")
    exit_stage = _STAGE_LABELS.get(c.status, c.status)
    c.status = "rejected"
    c.rejection_rating = rating
    c.notes = comment
    _log_history(c.id, f"Rejected at {exit_stage} stage. Rating: {rating}/10.", db)
    db.commit()

    if email_to:
        send_email(email_to, email_subject, plain_email_html(email_subject, email_body))
    return _candidate_dict(c)


def send_offer(
    candidate_id: int, designation: str, joining_date: str, ctc: str, manager: str,
    file_data: Optional[bytes], email_to: str, email_subject: str, email_body: str, db: Session,
) -> dict:
    from app.core.storage import upload_file
    from app.core.permissions import validate_document_upload
    from app.core.email import send_email, plain_email_html

    c = db.query(Candidate).filter(Candidate.id == candidate_id).first()
    if not c:
        raise HTTPException(status_code=404, detail="Candidate not found")
    if not joining_date:
        raise HTTPException(status_code=400, detail="Joining date is required.")

    if file_data:
        if len(file_data) > 10 * 1024 * 1024:
            raise HTTPException(status_code=400, detail="File too large (max 10 MB)")
        ext = validate_document_upload(file_data, {"pdf", "jpeg", "png"})
        ct = "application/pdf" if ext == "pdf" else ("image/jpeg" if ext == "jpg" else "image/png")
        object_name = f"offer-letters/{candidate_id}-{_uuid.uuid4().hex[:8]}.{ext}"
        c.offer_letter_url = upload_file(object_name, file_data, ct)

    if designation:
        c.position = designation
    c.expected_joining_date = joining_date
    c.offer_ctc = ctc or None
    c.offer_manager = manager or None
    was_resend = bool(c.offer_letter_released)
    c.offer_letter_released = True
    _log_history(c.id, f"{'Resent' if was_resend else 'Sent'} offer letter — Joining {joining_date}.", db)
    db.commit()

    if email_to:
        send_email(email_to, email_subject, plain_email_html(email_subject, email_body))
    return _candidate_dict(c)


# ── VENDORS ───────────────────────────────────────────────────────────────

def list_vendors(status: Optional[str], category: Optional[str], db: Session) -> list:
    q = db.query(Vendor)
    if status:
        q = q.filter(Vendor.status == status)
    if category:
        q = q.filter(Vendor.category == category)
    return [{
        "id": v.id, "name": v.name, "category": v.category,
        "purpose": getattr(v, "purpose", None),
        "contact_person": v.contact_person, "email": v.email, "phone": v.phone,
        "gstin": v.gstin, "address": v.address, "contract_value": v.contract_value,
        "billing": getattr(v, "billing", "Monthly"),
        "contract_start": v.contract_start, "contract_end": v.contract_end,
        "status": v.status, "rating": getattr(v, "rating", 0), "docs": getattr(v, "docs", 0),
        "contract_url": getattr(v, "contract_url", None), "notes": v.notes,
        "created_at": v.created_at.isoformat() if v.created_at else None,
    } for v in q.order_by(Vendor.name).all()]


def create_vendor(data: dict, db: Session) -> dict:
    v = Vendor(**data)
    db.add(v)
    db.commit()
    db.refresh(v)
    return {"id": v.id, "name": v.name}


def update_vendor(vendor_id: int, data: dict, db: Session) -> dict:
    v = db.query(Vendor).filter(Vendor.id == vendor_id).first()
    if not v:
        raise HTTPException(status_code=404, detail="Vendor not found")
    for field, value in data.items():
        setattr(v, field, value)
    db.commit()
    return {"status": "updated"}


def delete_vendor(vendor_id: int, db: Session) -> dict:
    v = db.query(Vendor).filter(Vendor.id == vendor_id).first()
    if not v:
        raise HTTPException(status_code=404, detail="Vendor not found")
    db.delete(v)
    db.commit()
    return {"status": "deleted"}


def upload_vendor_contract(vendor_id: int, file_data: bytes, db: Session) -> dict:
    from app.core.storage import upload_file
    from app.core.permissions import validate_document_upload
    v = db.query(Vendor).filter(Vendor.id == vendor_id).first()
    if not v:
        raise HTTPException(status_code=404, detail="Vendor not found")
    if len(file_data) > 10 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="File too large (max 10 MB)")
    ext = validate_document_upload(file_data, {"pdf", "jpeg", "png"})
    ct = "application/pdf" if ext == "pdf" else ("image/jpeg" if ext == "jpg" else "image/png")
    object_name = f"vendor-contracts/{vendor_id}/{_uuid.uuid4().hex[:8]}.{ext}"
    url = upload_file(object_name, file_data, ct)
    v.contract_url = url
    db.commit()
    return {"contract_url": url}


# ── HOLIDAYS ─────────────────────────────────────────────────────────────

WORK_LOCATIONS = ("bangalore", "kolkata")


def _holiday_dict(h: Holiday) -> dict:
    return {"id": h.id, "name": h.name, "date": h.date, "type": h.type, "year": h.year, "is_floating": bool(h.is_floating), "location": h.location}


def list_hr_holidays(year: int, location: Optional[str], db: Session) -> list:
    q = db.query(Holiday).filter(Holiday.year == year)
    if location:
        # Legacy holidays (location IS NULL, predating per-office calendars)
        # still show up under every tab so HR can see and re-file them.
        q = q.filter((Holiday.location == location) | (Holiday.location.is_(None)))
    holidays = q.order_by(Holiday.date).all()
    return [_holiday_dict(h) for h in holidays]


def create_holiday(name: str, date_str: str, htype: str, year: int, location: str, db: Session) -> dict:
    if location not in WORK_LOCATIONS:
        raise HTTPException(status_code=400, detail=f"Location must be one of: {', '.join(WORK_LOCATIONS)}")
    h = Holiday(name=name, date=date_str, type=htype, year=year, location=location)
    db.add(h)
    db.commit()
    db.refresh(h)
    return _holiday_dict(h)


def update_holiday(holiday_id: int, name: str, date_str: str, htype: str, year: int, location: str, db: Session) -> dict:
    if location not in WORK_LOCATIONS:
        raise HTTPException(status_code=400, detail=f"Location must be one of: {', '.join(WORK_LOCATIONS)}")
    h = db.query(Holiday).filter(Holiday.id == holiday_id).first()
    if not h:
        raise HTTPException(status_code=404, detail="Holiday not found")
    h.name = name
    h.date = date_str
    h.type = htype
    h.year = year
    h.location = location
    db.commit()
    return _holiday_dict(h)


def toggle_floating_holiday(holiday_id: int, db: Session) -> dict:
    h = db.query(Holiday).filter(Holiday.id == holiday_id).first()
    if not h:
        raise HTTPException(status_code=404, detail="Holiday not found")
    h.is_floating = not bool(h.is_floating)
    db.commit()
    return _holiday_dict(h)


def delete_holiday(holiday_id: int, db: Session) -> dict:
    h = db.query(Holiday).filter(Holiday.id == holiday_id).first()
    if not h:
        raise HTTPException(status_code=404, detail="Holiday not found")
    db.delete(h)
    db.commit()
    return {"message": "Holiday deleted"}
