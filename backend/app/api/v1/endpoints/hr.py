from fastapi import APIRouter, Depends, HTTPException, Query, UploadFile, File, Form
from sqlalchemy.orm import Session
from sqlalchemy import func, and_, or_
from datetime import date, datetime, timezone, timedelta
from typing import Optional
from pydantic import BaseModel

from app.core.database import get_db
from app.api.dependencies.auth import get_current_user
from app.core.email import (
    send_email,
    leave_status_email_html,
    salary_published_email_html,
    salary_slip_pdf_email_html,
    claim_status_email_html,
)
from app.models.user import User
from app.models.employee_profile import EmployeeProfile
from app.models.leave import Leave
from app.models.leave_balance import LeaveBalance
from app.api.v1.endpoints.leaves import get_or_create_balance, _balance_dict, _BALANCE_MAP
from app.models.attendance import Attendance
from app.models.resignation import Resignation
from app.models.reimbursement import Reimbursement
from app.models.salary_slip import SalarySlip
from app.models.support_ticket import SupportTicket
from app.models.recruitment import JobOpening, Candidate
from app.models.vendor import Vendor
from app.models.holiday import Holiday

router = APIRouter()

HR_ROLES = ("hr", "product_owner")


def _hr_required(current_user: User = Depends(get_current_user)) -> User:
    if current_user.role not in HR_ROLES:
        raise HTTPException(status_code=403, detail="HR access required")
    return current_user


# ─────────────────────────────────────────────────────────────
# HR DASHBOARD — KPIs
# ─────────────────────────────────────────────────────────────

@router.get("/dashboard")
def hr_dashboard(
    current_user: User = Depends(_hr_required),
    db: Session = Depends(get_db),
):
    today = date.today()
    month_start = today.replace(day=1)
    _IST = timezone(timedelta(hours=5, minutes=30))

    total_employees = db.query(User).filter(
        User.is_active == True,
        User.role != "admin",
        User.is_system == False,
    ).count()

    on_hold = db.query(User).filter(User.account_status == "on_hold").count()
    on_notice = db.query(User).filter(User.account_status == "notice_period").count()

    present_today = db.query(Attendance).filter(
        Attendance.date == today,
        Attendance.punch_in.isnot(None),
    ).count()

    on_leave_today = db.query(Leave).filter(
        Leave.start_date <= today,
        Leave.end_date >= today,
        Leave.status == "approved",
    ).count()

    absent_today = max(0, total_employees - present_today - on_leave_today)

    pending_leaves = db.query(Leave).filter(Leave.status == "pending").count()
    pending_claims = db.query(Reimbursement).filter(Reimbursement.status == "submitted").count()
    pending_resignations = db.query(Resignation).filter(Resignation.status == "pending").count()

    new_hires = db.query(User).filter(
        User.created_at >= datetime.combine(month_start, datetime.min.time()).replace(tzinfo=timezone.utc),
        User.role != "admin",
        User.is_system == False,
    ).count()

    open_tickets = db.query(SupportTicket).filter(
        SupportTicket.status.in_(["open", "in_progress"])
    ).count()

    salary_published = db.query(SalarySlip).filter(
        SalarySlip.year == today.year,
        SalarySlip.month == today.month,
        SalarySlip.is_published == True,
    ).count()

    open_jobs = db.query(JobOpening).filter(JobOpening.status == "open").count()
    total_candidates = db.query(Candidate).count()

    # Department distribution
    dept_rows = (
        db.query(EmployeeProfile.department, func.count(EmployeeProfile.id))
        .join(User, User.id == EmployeeProfile.user_id)
        .filter(User.is_active == True, User.role != "admin")
        .group_by(EmployeeProfile.department)
        .all()
    )
    dept_dist = [{"department": d or "Unassigned", "count": c} for d, c in dept_rows]

    # Attendance trend last 7 days
    trend = []
    for i in range(6, -1, -1):
        d = today - timedelta(days=i)
        cnt = db.query(Attendance).filter(
            Attendance.date == d,
            Attendance.punch_in.isnot(None),
        ).count()
        trend.append({"date": d.isoformat(), "present": cnt})

    # Role distribution
    role_rows = (
        db.query(User.role, func.count(User.id))
        .filter(User.is_active == True, User.role != "admin", User.is_system == False)
        .group_by(User.role)
        .all()
    )
    role_dist = [{"role": r, "count": c} for r, c in role_rows]

    # Avg hours worked this month
    month_att = db.query(Attendance).filter(
        Attendance.date >= month_start,
        Attendance.punch_in.isnot(None),
        Attendance.punch_out.isnot(None),
    ).all()
    avg_hours = 0.0
    if month_att:
        total_sec = sum(
            (r.punch_out - r.punch_in).total_seconds()
            for r in month_att
            if r.punch_in and r.punch_out
        )
        avg_hours = round(total_sec / len(month_att) / 3600, 2)

    # Claims summary
    claims_by_status = {}
    for status in ("submitted", "approved", "paid", "rejected"):
        claims_by_status[status] = db.query(Reimbursement).filter(
            Reimbursement.status == status
        ).count()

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


# ─────────────────────────────────────────────────────────────
# EMPLOYEE MANAGEMENT
# ─────────────────────────────────────────────────────────────

@router.get("/employees")
def list_employees(
    search: Optional[str] = Query(None),
    department: Optional[str] = Query(None),
    role: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    current_user: User = Depends(_hr_required),
    db: Session = Depends(get_db),
):
    q = db.query(User).filter(User.is_system == False, User.role != "admin")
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
        })
    return result


@router.get("/employees/{user_id}")
def get_employee(
    user_id: int,
    current_user: User = Depends(_hr_required),
    db: Session = Depends(get_db),
):
    u = db.query(User).filter(User.id == user_id).first()
    if not u:
        raise HTTPException(status_code=404, detail="Employee not found")
    p = u.profile
    return {
        "id": u.id,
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
        "personal_address_line1": p.personal_address_line1 if p else None,
        "personal_city": p.personal_city if p else None,
        "personal_state": p.personal_state if p else None,
        "bank_name": p.bank_name if p else None,
        "account_number": p.account_number if p else None,
        "ifsc_code": p.ifsc_code if p else None,
        "manager_id": p.manager_id if p else None,
    }


class EmployeeUpdateRequest(BaseModel):
    first_name: Optional[str] = None
    last_name: Optional[str] = None
    role: Optional[str] = None
    department: Optional[str] = None
    designation: Optional[str] = None
    phone: Optional[str] = None
    date_of_birth: Optional[str] = None
    date_of_joining: Optional[str] = None
    manager_id: Optional[int] = None


@router.patch("/employees/{user_id}")
def update_employee(
    user_id: int,
    data: EmployeeUpdateRequest,
    current_user: User = Depends(_hr_required),
    db: Session = Depends(get_db),
):
    u = db.query(User).filter(User.id == user_id).first()
    if not u:
        raise HTTPException(status_code=404, detail="Employee not found")
    if data.first_name is not None:
        u.first_name = data.first_name
    if data.last_name is not None:
        u.last_name = data.last_name
    if data.role is not None:
        u.role = data.role

    p = u.profile
    if not p:
        p = EmployeeProfile(user_id=user_id)
        db.add(p)
    if data.department is not None:
        p.department = data.department
    if data.designation is not None:
        p.designation = data.designation
    if data.phone is not None:
        p.phone = data.phone
    if data.date_of_birth is not None:
        try:
            p.date_of_birth = date.fromisoformat(data.date_of_birth)
        except ValueError:
            pass
    if data.date_of_joining is not None:
        p.date_of_joining = data.date_of_joining or None
    if data.manager_id is not None:
        p.manager_id = data.manager_id

    db.commit()
    return {"status": "updated"}


@router.post("/employees/{user_id}/toggle-hold")
def toggle_hold(
    user_id: int,
    current_user: User = Depends(_hr_required),
    db: Session = Depends(get_db),
):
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


# ─────────────────────────────────────────────────────────────
# LEAVE MANAGEMENT
# ─────────────────────────────────────────────────────────────

@router.get("/leaves")
def list_leaves(
    status: Optional[str] = Query(None),
    current_user: User = Depends(_hr_required),
    db: Session = Depends(get_db),
):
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
            "status": lv.status,
            "days": (lv.end_date - lv.start_date).days + 1,
        })
    return result


@router.post("/leaves/{leave_id}/approve")
def approve_leave(
    leave_id: int,
    current_user: User = Depends(_hr_required),
    db: Session = Depends(get_db),
):
    lv = db.query(Leave).filter(Leave.id == leave_id).first()
    if not lv:
        raise HTTPException(status_code=404, detail="Leave not found")
    if lv.status not in ("pending", "pm_approved"):
        raise HTTPException(status_code=400, detail=f"Leave is already {lv.status}")
    lv.status = "approved"
    db.commit()
    employee = lv.user
    if employee:
        days = lv.working_days if lv.working_days else (lv.end_date - lv.start_date).days + 1
        send_email(
            employee.email,
            "Your Leave Request Has Been Approved",
            leave_status_email_html(
                employee.first_name, lv.leave_type,
                lv.start_date.isoformat(), lv.end_date.isoformat(),
                days, "approved",
            ),
        )
    return {"status": "approved"}


@router.post("/leaves/{leave_id}/reject")
def reject_leave(
    leave_id: int,
    current_user: User = Depends(_hr_required),
    db: Session = Depends(get_db),
):
    lv = db.query(Leave).filter(Leave.id == leave_id).first()
    if not lv:
        raise HTTPException(status_code=404, detail="Leave not found")
    if lv.status not in ("pending", "pm_approved"):
        raise HTTPException(status_code=400, detail=f"Leave is already {lv.status}")
    # Use working_days (stored at application time) so weekends are not counted
    days = lv.working_days if lv.working_days else (lv.end_date - lv.start_date).days + 1
    leave_type = lv.leave_type.lower()
    lv.status = "rejected"
    db.commit()

    # Restore exact balance that was deducted on application
    if leave_type in _BALANCE_MAP:
        balance = db.query(LeaveBalance).filter(
            LeaveBalance.user_id == lv.user_id,
            LeaveBalance.year == lv.start_date.year,
        ).first()
        if balance:
            _, used_field = _BALANCE_MAP[leave_type]
            setattr(balance, used_field, max(0, getattr(balance, used_field) - days))
            db.commit()

    employee = lv.user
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
    return {"status": "rejected"}


# ─────────────────────────────────────────────────────────────
# LEAVE BALANCE (HR VIEW)
# ─────────────────────────────────────────────────────────────

@router.get("/leave-balances")
def list_leave_balances(
    year: Optional[int] = Query(None),
    current_user: User = Depends(_hr_required),
    db: Session = Depends(get_db),
):
    """Return leave balances for all non-system employees for the given year (defaults to current)."""
    from datetime import datetime as _dt
    target_year = year or _dt.now().year
    employees = db.query(User).filter(
        User.is_system == False,  # noqa: E712
        User.role != "admin",
        User.is_active == True,  # noqa: E712
    ).order_by(User.first_name).all()
    result = []
    for emp in employees:
        bal = get_or_create_balance(emp, target_year, db)
        result.append({
            "user_id": emp.id,
            "employee_name": f"{emp.first_name} {emp.last_name}",
            "email": emp.email,
            "role": emp.role,
            **_balance_dict(bal),
        })
    return result


@router.get("/leave-balances/{user_id}")
def get_employee_leave_balance(
    user_id: int,
    year: Optional[int] = Query(None),
    current_user: User = Depends(_hr_required),
    db: Session = Depends(get_db),
):
    from datetime import datetime as _dt
    target_year = year or _dt.now().year
    emp = db.query(User).filter(User.id == user_id).first()
    if not emp:
        raise HTTPException(status_code=404, detail="Employee not found")
    bal = get_or_create_balance(emp, target_year, db)
    return {
        "user_id": emp.id,
        "employee_name": f"{emp.first_name} {emp.last_name}",
        **_balance_dict(bal),
    }


class BalanceAdjust(BaseModel):
    leave_type: str  # casual | sick | paid
    field: str       # total | used
    value: int


@router.patch("/leave-balances/{user_id}/adjust")
def adjust_leave_balance(
    user_id: int,
    data: BalanceAdjust,
    year: Optional[int] = Query(None),
    current_user: User = Depends(_hr_required),
    db: Session = Depends(get_db),
):
    """HR can manually adjust a balance total or used count."""
    from datetime import datetime as _dt
    target_year = year or _dt.now().year
    emp = db.query(User).filter(User.id == user_id).first()
    if not emp:
        raise HTTPException(status_code=404, detail="Employee not found")
    bal = get_or_create_balance(emp, target_year, db)
    field_name = f"{data.leave_type}_{data.field}"
    if not hasattr(bal, field_name):
        raise HTTPException(status_code=400, detail=f"Invalid field: {field_name}")
    setattr(bal, field_name, max(0, data.value))
    db.commit()
    return _balance_dict(bal)


# ─────────────────────────────────────────────────────────────
# CLAIMS MANAGEMENT
# ─────────────────────────────────────────────────────────────

@router.get("/claims")
def list_claims(
    status: Optional[str] = Query(None),
    current_user: User = Depends(_hr_required),
    db: Session = Depends(get_db),
):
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


class ClaimStatusUpdate(BaseModel):
    status: str
    rejection_reason: Optional[str] = None


@router.patch("/claims/{claim_id}/status")
def update_claim_status(
    claim_id: int,
    data: ClaimStatusUpdate,
    current_user: User = Depends(_hr_required),
    db: Session = Depends(get_db),
):
    valid = {"submitted", "approved", "paid", "rejected"}
    if data.status not in valid:
        raise HTTPException(status_code=400, detail=f"Invalid status")
    c = db.query(Reimbursement).filter(Reimbursement.id == claim_id).first()
    if not c:
        raise HTTPException(status_code=404, detail="Claim not found")
    c.status = data.status
    db.commit()
    employee = c.user
    if employee:
        send_email(
            employee.email,
            f"Reimbursement Claim Update — {c.claim_type.replace('_', ' ').title()}",
            claim_status_email_html(employee.first_name, c.claim_type, float(c.amount), data.status),
        )
    return {"status": data.status}


# ─────────────────────────────────────────────────────────────
# EXIT FORMALITY
# ─────────────────────────────────────────────────────────────

@router.get("/exit")
def list_resignations(
    current_user: User = Depends(_hr_required),
    db: Session = Depends(get_db),
):
    rows = db.query(Resignation).order_by(Resignation.submitted_at.desc()).all()
    result = []
    for r in rows:
        u = r.user
        result.append({
            "id": r.id,
            "user_id": r.user_id,
            "employee_name": f"{u.first_name} {u.last_name}" if u else "Unknown",
            "employee_email": u.email if u else None,
            "status": r.status,
            "reason": r.reason,
            "notice_days": r.notice_days,
            "submitted_at": r.submitted_at.isoformat() if r.submitted_at else None,
            "accepted_at": r.accepted_at.isoformat() if r.accepted_at else None,
            "notice_end_date": r.notice_end_date.isoformat() if r.notice_end_date else None,
            "account_status": u.account_status if u else None,
        })
    return result


@router.post("/exit/{resignation_id}/accept")
def accept_resignation_hr(
    resignation_id: int,
    current_user: User = Depends(_hr_required),
    db: Session = Depends(get_db),
):
    from datetime import timedelta
    r = db.query(Resignation).filter(Resignation.id == resignation_id).first()
    if not r:
        raise HTTPException(status_code=404, detail="Resignation not found")
    if r.status != "pending":
        raise HTTPException(status_code=400, detail=f"Cannot accept a {r.status} resignation")
    now = datetime.now(timezone.utc)
    r.status = "accepted"
    r.accepted_at = now
    r.notice_end_date = now + timedelta(days=r.notice_days)
    employee = db.query(User).filter(User.id == r.user_id).first()
    if employee:
        employee.account_status = "notice_period"
    db.commit()
    try:
        from app.utils.email import send_resignation_accepted
        if employee:
            send_resignation_accepted(
                f"{employee.first_name} {employee.last_name}",
                employee.email,
                r.notice_end_date.strftime("%d %B %Y"),
            )
    except Exception:
        pass
    return {"status": "accepted"}


@router.post("/exit/{resignation_id}/reject")
def reject_resignation(
    resignation_id: int,
    current_user: User = Depends(_hr_required),
    db: Session = Depends(get_db),
):
    r = db.query(Resignation).filter(Resignation.id == resignation_id).first()
    if not r:
        raise HTTPException(status_code=404, detail="Resignation not found")
    if r.status not in ("pending", "accepted"):
        raise HTTPException(status_code=400, detail=f"Cannot reject a {r.status} resignation")
    r.status = "rejected"
    employee = db.query(User).filter(User.id == r.user_id).first()
    if employee:
        employee.account_status = "active"
    db.commit()
    try:
        from app.utils.email import send_resignation_rejected
        if employee and employee.email:
            send_resignation_rejected(
                f"{employee.first_name} {employee.last_name}",
                employee.email,
            )
    except Exception:
        pass
    return {"status": "rejected"}


# ─────────────────────────────────────────────────────────────
# ATTENDANCE REGULATION
# ─────────────────────────────────────────────────────────────

@router.get("/attendance")
def list_all_attendance(
    from_date: Optional[str] = Query(None),
    to_date: Optional[str] = Query(None),
    user_id: Optional[int] = Query(None),
    current_user: User = Depends(_hr_required),
    db: Session = Depends(get_db),
):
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
        _IST = timezone(timedelta(hours=5, minutes=30))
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


class AttendanceCorrection(BaseModel):
    punch_in: Optional[str] = None   # ISO datetime string
    punch_out: Optional[str] = None  # ISO datetime string
    notes: Optional[str] = None


@router.patch("/attendance/{record_id}")
def correct_attendance(
    record_id: int,
    data: AttendanceCorrection,
    current_user: User = Depends(_hr_required),
    db: Session = Depends(get_db),
):
    r = db.query(Attendance).filter(Attendance.id == record_id).first()
    if not r:
        raise HTTPException(status_code=404, detail="Attendance record not found")
    _IST = timezone(timedelta(hours=5, minutes=30))
    if data.punch_in is not None:
        try:
            dt = datetime.fromisoformat(data.punch_in)
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=_IST)
            r.punch_in = dt.astimezone(timezone.utc)
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid punch_in format")
    if data.punch_out is not None:
        try:
            dt = datetime.fromisoformat(data.punch_out)
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=_IST)
            r.punch_out = dt.astimezone(timezone.utc)
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid punch_out format")
    if data.notes is not None:
        r.notes = data.notes
    # Recalculate total_worked_seconds whenever both punch times are present
    if r.punch_in is not None and r.punch_out is not None:
        pi = r.punch_in
        po = r.punch_out
        if pi.tzinfo is None:
            pi = pi.replace(tzinfo=timezone.utc)
        if po.tzinfo is None:
            po = po.replace(tzinfo=timezone.utc)
        r.total_worked_seconds = max(0, int((po - pi).total_seconds()))
    db.commit()
    return {"status": "updated"}


# ─────────────────────────────────────────────────────────────
# SALARY MANAGEMENT
# ─────────────────────────────────────────────────────────────

@router.get("/salary/slips")
def list_all_slips(
    year: Optional[int] = Query(None),
    month: Optional[int] = Query(None),
    current_user: User = Depends(_hr_required),
    db: Session = Depends(get_db),
):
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
            "id": s.id,
            "user_id": s.user_id,
            "employee_name": f"{u.first_name} {u.last_name}" if u else "Unknown",
            "month": s.month,
            "year": s.year,
            "gross": gross,
            "net": gross - ded,
            "is_published": s.is_published,
            "pdf_url": getattr(s, "pdf_url", None),
            # Individual components for edit modal pre-population
            "employee_code": s.employee_code,
            "pan": s.pan,
            "aadhar": s.aadhar,
            "uan": s.uan,
            "basic": s.basic,
            "hra": s.hra,
            "food_allowance": s.food_allowance,
            "lta": s.lta,
            "conveyance": s.conveyance,
            "special_allowance": s.special_allowance,
            "provident_fund": s.provident_fund,
            "professional_tax": s.professional_tax,
            "income_tax": s.income_tax,
            "advance_loan": s.advance_loan,
            "other_deduction": s.other_deduction,
        })
    return result


@router.patch("/salary/slips/{slip_id}/publish")
def toggle_publish(
    slip_id: int,
    current_user: User = Depends(_hr_required),
    db: Session = Depends(get_db),
):
    s = db.query(SalarySlip).filter(SalarySlip.id == slip_id).first()
    if not s:
        raise HTTPException(status_code=404, detail="Salary slip not found")
    if s.is_published:
        raise HTTPException(status_code=400, detail="Payslip is already published and cannot be unpublished")
    was_published = False
    s.is_published = True
    db.commit()
    if s.is_published and not was_published:
        from datetime import datetime, timezone as _tz
        employee = db.query(User).filter(User.id == s.user_id).first()
        if employee:
            gross = s.basic + s.hra + s.food_allowance + s.lta + s.conveyance + s.special_allowance
            ded = s.provident_fund + s.professional_tax + s.income_tax + s.advance_loan + s.other_deduction
            months = ["January","February","March","April","May","June","July","August","September","October","November","December"]
            send_email(
                employee.email,
                f"Salary Slip Available — {months[s.month - 1]} {s.year}",
                salary_published_email_html(employee.first_name, months[s.month - 1], s.year, float(gross), float(gross - ded)),
            )

            # Auto-settle all approved reimbursements for this employee
            from app.models.reimbursement import Reimbursement as _Reimb
            now = datetime.now(_tz.utc)
            pending = db.query(_Reimb).filter(
                _Reimb.user_id == s.user_id,
                _Reimb.status == "approved",
            ).all()
            for r in pending:
                r.status = "paid"
                r.paid_at = now
            if pending:
                db.commit()

    return {"is_published": s.is_published}


@router.post("/salary/slips/{slip_id}/upload-pdf")
async def upload_slip_pdf(
    slip_id: int,
    file: UploadFile = File(...),
    current_user: User = Depends(_hr_required),
    db: Session = Depends(get_db),
):
    from app.core.storage import upload_file
    import uuid as _uuid
    slip = db.query(SalarySlip).filter(SalarySlip.id == slip_id).first()
    if not slip:
        raise HTTPException(status_code=404, detail="Salary slip not found")
    data = await file.read()
    if len(data) > 10 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="File too large (max 10 MB)")
    if (file.content_type or "").lower() != "application/pdf":
        raise HTTPException(status_code=400, detail="Only PDF files are allowed")
    from app.core.pdf_parser import validate_payslip_pdf, parse_salary_pdf
    ok, reason = validate_payslip_pdf(data)
    if not ok:
        raise HTTPException(status_code=400, detail=reason)
    object_name = f"salary-slips/{slip.year}/{slip.month}/{slip.user_id}-{_uuid.uuid4().hex[:8]}.pdf"
    url = upload_file(object_name, data, "application/pdf")
    slip.pdf_url = url

    # Auto-extract salary fields from the PDF, but only fill blanks —
    # never overwrite figures HR has already entered/corrected.
    from app.core.pdf_parser import parse_salary_pdf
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

    # Email notification to the employee
    import calendar as _cal
    employee = db.query(User).filter(User.id == slip.user_id).first()
    if employee and employee.email:
        month_name = _cal.month_name[slip.month]
        send_email(
            employee.email,
            f"Salary Slip Available — {month_name} {slip.year}",
            salary_slip_pdf_email_html(employee.first_name, month_name, slip.year),
        )

    gross = slip.basic + slip.hra + slip.food_allowance + slip.lta + slip.conveyance + slip.special_allowance
    ded = slip.provident_fund + slip.professional_tax + slip.income_tax + slip.advance_loan + slip.other_deduction
    return {"pdf_url": url, "gross": gross, "net": gross - ded}


@router.post("/salary/slips/upload-new")
async def upload_new_slip(
    user_id: int = Form(...),
    month: int = Form(...),
    year: int = Form(...),
    file: UploadFile = File(...),
    employee_code: str = Form(''),
    pan: str = Form(''),
    aadhar: str = Form(''),
    uan: str = Form(''),
    basic: float = Form(0),
    hra: float = Form(0),
    food_allowance: float = Form(0),
    lta: float = Form(0),
    conveyance: float = Form(0),
    special_allowance: float = Form(0),
    provident_fund: float = Form(0),
    professional_tax: float = Form(0),
    income_tax: float = Form(0),
    advance_loan: float = Form(0),
    other_deduction: float = Form(0),
    current_user: User = Depends(_hr_required),
    db: Session = Depends(get_db),
):
    """Create (or update) a salary slip record and upload the PDF in one step."""
    from app.core.storage import upload_file as _upload
    import uuid as _uuid
    import calendar as _cal

    employee = db.query(User).filter(User.id == user_id, User.is_system == False).first()  # noqa: E712
    if not employee:
        raise HTTPException(status_code=404, detail="Employee not found")
    if not 1 <= month <= 12:
        raise HTTPException(status_code=400, detail="Month must be 1–12")

    data = await file.read()
    if len(data) > 20 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="File too large (max 20 MB)")
    if (file.content_type or "").lower() != "application/pdf":
        raise HTTPException(status_code=400, detail="Only PDF files are allowed")
    from app.core.pdf_parser import validate_payslip_pdf, parse_salary_pdf
    ok, reason = validate_payslip_pdf(data)
    if not ok:
        raise HTTPException(status_code=400, detail=reason)

    # ── Auto-extract salary fields from the PDF ──────────────────────
    parsed = parse_salary_pdf(data)

    # Merge: a value the HR typed in the form wins; otherwise use what we
    # parsed from the PDF. (Form numeric default is 0, text default is '').
    def _num(form_val: float, key: str) -> float:
        return form_val if form_val else float(parsed.get(key) or 0)

    def _txt(form_val: str, key: str):
        return form_val if form_val else (parsed.get(key) or None)

    final = {
        "employee_code": _txt(employee_code, "employee_code"),
        "pan": _txt(pan, "pan"),
        "aadhar": _txt(aadhar, "aadhar"),
        "uan": _txt(uan, "uan"),
        "basic": _num(basic, "basic"),
        "hra": _num(hra, "hra"),
        "food_allowance": _num(food_allowance, "food_allowance"),
        "lta": _num(lta, "lta"),
        "conveyance": _num(conveyance, "conveyance"),
        "special_allowance": _num(special_allowance, "special_allowance"),
        "provident_fund": _num(provident_fund, "provident_fund"),
        "professional_tax": _num(professional_tax, "professional_tax"),
        "income_tax": _num(income_tax, "income_tax"),
        "advance_loan": _num(advance_loan, "advance_loan"),
        "other_deduction": _num(other_deduction, "other_deduction"),
    }

    # Find existing slip or create one
    slip = db.query(SalarySlip).filter(
        SalarySlip.user_id == user_id,
        SalarySlip.month == month,
        SalarySlip.year == year,
    ).first()
    if not slip:
        slip = SalarySlip(user_id=user_id, month=month, year=year, is_published=True)
        db.add(slip)

    for field, value in final.items():
        setattr(slip, field, value)

    object_name = f"salary-slips/{year}/{month}/{user_id}-{_uuid.uuid4().hex[:8]}.pdf"
    url = _upload(object_name, data, "application/pdf")
    slip.pdf_url = url
    slip.is_published = True
    db.commit()
    db.refresh(slip)

    # Auto-settle all approved reimbursements for this employee
    from app.models.reimbursement import Reimbursement as _Reimb2
    from datetime import datetime as _dt2, timezone as _tz2
    _now2 = _dt2.now(_tz2.utc)
    for _r in db.query(_Reimb2).filter(_Reimb2.user_id == user_id, _Reimb2.status == "approved").all():
        _r.status = "paid"
        _r.paid_at = _now2
    db.commit()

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
        "id": slip.id,
        "user_id": user_id,
        "employee_name": f"{employee.first_name} {employee.last_name}",
        "month": month,
        "year": year,
        "pdf_url": url,
        "is_published": True,
        "gross": gross,
        "net": gross - ded,
        **final,
    }



@router.patch("/salary/slips/{slip_id}/details")
async def update_slip_details(
    slip_id: int,
    current_user: User = Depends(_hr_required),
    db: Session = Depends(get_db),
    employee_code: str = Form(''),
    pan: str = Form(''),
    aadhar: str = Form(''),
    uan: str = Form(''),
    basic: float = Form(0),
    hra: float = Form(0),
    food_allowance: float = Form(0),
    lta: float = Form(0),
    conveyance: float = Form(0),
    special_allowance: float = Form(0),
    provident_fund: float = Form(0),
    professional_tax: float = Form(0),
    income_tax: float = Form(0),
    advance_loan: float = Form(0),
    other_deduction: float = Form(0),
):
    slip = db.query(SalarySlip).filter(SalarySlip.id == slip_id).first()
    if not slip:
        raise HTTPException(status_code=404, detail="Salary slip not found")
    if employee_code: slip.employee_code = employee_code
    if pan: slip.pan = pan
    if aadhar: slip.aadhar = aadhar
    if uan: slip.uan = uan
    slip.basic = basic; slip.hra = hra; slip.food_allowance = food_allowance
    slip.lta = lta; slip.conveyance = conveyance; slip.special_allowance = special_allowance
    slip.provident_fund = provident_fund; slip.professional_tax = professional_tax
    slip.income_tax = income_tax; slip.advance_loan = advance_loan
    slip.other_deduction = other_deduction
    db.commit()
    gross = basic + hra + food_allowance + lta + conveyance + special_allowance
    net = gross - (provident_fund + professional_tax + income_tax + advance_loan + other_deduction)
    return {"id": slip_id, "gross": gross, "net": net}


@router.delete("/salary/slips/{slip_id}", status_code=204)
def delete_salary_slip(
    slip_id: int,
    current_user: User = Depends(_hr_required),
    db: Session = Depends(get_db),
):
    slip = db.query(SalarySlip).filter(SalarySlip.id == slip_id).first()
    if not slip:
        raise HTTPException(status_code=404, detail="Salary slip not found")

    if slip.pdf_url:
        from app.core.storage import delete_file as _delete_file
        from app.core.config import settings as _settings
        prefix = f"/minio/{_settings.MINIO_BUCKET}/"
        if slip.pdf_url.startswith(prefix):
            _delete_file(slip.pdf_url[len(prefix):])

    db.delete(slip)
    db.commit()

# ─────────────────────────────────────────────────────────────
# RECRUITMENT
# ─────────────────────────────────────────────────────────────

@router.get("/recruitment/jobs")
def list_jobs(
    current_user: User = Depends(_hr_required),
    db: Session = Depends(get_db),
):
    jobs = db.query(JobOpening).order_by(JobOpening.created_at.desc()).all()
    return [{
        "id": j.id,
        "title": j.title,
        "department": j.department,
        "location": j.location,
        "job_type": j.job_type,
        "status": j.status,
        "positions": j.positions,
        "description": j.description,
        "requirements": j.requirements,
        "created_at": j.created_at.isoformat() if j.created_at else None,
        "candidate_count": len(j.candidates),
    } for j in jobs]


class JobOpeningRequest(BaseModel):
    title: str
    department: Optional[str] = None
    location: Optional[str] = None
    job_type: str = "full_time"
    description: Optional[str] = None
    requirements: Optional[str] = None
    status: str = "open"
    positions: int = 1


@router.post("/recruitment/jobs")
def create_job(
    data: JobOpeningRequest,
    current_user: User = Depends(_hr_required),
    db: Session = Depends(get_db),
):
    job = JobOpening(**data.model_dump())
    db.add(job)
    db.commit()
    db.refresh(job)
    return {"id": job.id, "title": job.title, "status": job.status}


@router.patch("/recruitment/jobs/{job_id}")
def update_job(
    job_id: int,
    data: JobOpeningRequest,
    current_user: User = Depends(_hr_required),
    db: Session = Depends(get_db),
):
    job = db.query(JobOpening).filter(JobOpening.id == job_id).first()
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    for field, value in data.model_dump(exclude_unset=True).items():
        setattr(job, field, value)
    db.commit()
    return {"status": "updated"}


@router.delete("/recruitment/jobs/{job_id}")
def delete_job(
    job_id: int,
    current_user: User = Depends(_hr_required),
    db: Session = Depends(get_db),
):
    job = db.query(JobOpening).filter(JobOpening.id == job_id).first()
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    db.delete(job)
    db.commit()
    return {"status": "deleted"}


@router.get("/recruitment/candidates")
def list_candidates(
    job_id: Optional[int] = Query(None),
    status: Optional[str] = Query(None),
    current_user: User = Depends(_hr_required),
    db: Session = Depends(get_db),
):
    q = db.query(Candidate)
    if job_id:
        q = q.filter(Candidate.job_opening_id == job_id)
    if status:
        q = q.filter(Candidate.status == status)
    candidates = q.order_by(Candidate.applied_at.desc()).all()
    return [{
        "id": c.id,
        "job_opening_id": c.job_opening_id,
        "job_title": c.job_opening.title if c.job_opening else None,
        "name": c.name,
        "email": c.email,
        "phone": c.phone,
        "position": getattr(c, "position", None),
        "resume_url": c.resume_url,
        "status": c.status,
        "source": c.source,
        "offer_letter_released": getattr(c, "offer_letter_released", False),
        "expected_joining_date": getattr(c, "expected_joining_date", None),
        "notes": c.notes,
        "applied_at": c.applied_at.isoformat() if c.applied_at else None,
    } for c in candidates]


class CandidateRequest(BaseModel):
    job_opening_id: Optional[int] = None
    name: str
    email: Optional[str] = None
    phone: Optional[str] = None
    position: Optional[str] = None
    resume_url: Optional[str] = None
    status: str = "applied"
    source: Optional[str] = None
    offer_letter_released: bool = False
    expected_joining_date: Optional[str] = None
    notes: Optional[str] = None


@router.post("/recruitment/candidates")
def create_candidate(
    data: CandidateRequest,
    current_user: User = Depends(_hr_required),
    db: Session = Depends(get_db),
):
    c = Candidate(**data.model_dump())
    db.add(c)
    db.commit()
    db.refresh(c)
    return {"id": c.id, "name": c.name, "status": c.status}


@router.patch("/recruitment/candidates/{candidate_id}")
def update_candidate(
    candidate_id: int,
    data: CandidateRequest,
    current_user: User = Depends(_hr_required),
    db: Session = Depends(get_db),
):
    c = db.query(Candidate).filter(Candidate.id == candidate_id).first()
    if not c:
        raise HTTPException(status_code=404, detail="Candidate not found")
    for field, value in data.model_dump(exclude_unset=True).items():
        setattr(c, field, value)
    db.commit()
    return {"status": "updated"}


@router.delete("/recruitment/candidates/{candidate_id}")
def delete_candidate(
    candidate_id: int,
    current_user: User = Depends(_hr_required),
    db: Session = Depends(get_db),
):
    c = db.query(Candidate).filter(Candidate.id == candidate_id).first()
    if not c:
        raise HTTPException(status_code=404, detail="Candidate not found")
    db.delete(c)
    db.commit()
    return {"status": "deleted"}


@router.post("/recruitment/candidates/{candidate_id}/upload-cv")
async def upload_candidate_cv(
    candidate_id: int,
    file: UploadFile = File(...),
    current_user: User = Depends(_hr_required),
    db: Session = Depends(get_db),
):
    from app.core.storage import upload_file
    import uuid as _uuid
    c = db.query(Candidate).filter(Candidate.id == candidate_id).first()
    if not c:
        raise HTTPException(status_code=404, detail="Candidate not found")
    data = await file.read()
    if len(data) > 10 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="File too large (max 10 MB)")
    ct = (file.content_type or "").lower()
    if ct not in ("application/pdf", "image/jpeg", "image/png"):
        raise HTTPException(status_code=400, detail="Only PDF, JPG, and PNG files are allowed")
    ext = "pdf" if ct == "application/pdf" else ("jpg" if ct == "image/jpeg" else "png")
    object_name = f"cvs/{candidate_id}-{_uuid.uuid4().hex[:8]}.{ext}"
    url = upload_file(object_name, data, ct)
    c.resume_url = url
    db.commit()
    return {"resume_url": url}


# ─────────────────────────────────────────────────────────────
# VENDOR MANAGEMENT
# ─────────────────────────────────────────────────────────────

@router.get("/vendors")
def list_vendors(
    status: Optional[str] = Query(None),
    category: Optional[str] = Query(None),
    current_user: User = Depends(_hr_required),
    db: Session = Depends(get_db),
):
    q = db.query(Vendor)
    if status:
        q = q.filter(Vendor.status == status)
    if category:
        q = q.filter(Vendor.category == category)
    vendors = q.order_by(Vendor.name).all()
    return [{
        "id": v.id,
        "name": v.name,
        "category": v.category,
        "purpose": getattr(v, "purpose", None),
        "contact_person": v.contact_person,
        "email": v.email,
        "phone": v.phone,
        "gstin": v.gstin,
        "address": v.address,
        "contract_value": v.contract_value,
        "billing": getattr(v, "billing", "Monthly"),
        "contract_start": v.contract_start,
        "contract_end": v.contract_end,
        "status": v.status,
        "rating": getattr(v, "rating", 0),
        "docs": getattr(v, "docs", 0),
        "contract_url": getattr(v, "contract_url", None),
        "notes": v.notes,
        "created_at": v.created_at.isoformat() if v.created_at else None,
    } for v in vendors]


class VendorRequest(BaseModel):
    name: str
    category: Optional[str] = None
    purpose: Optional[str] = None
    contact_person: Optional[str] = None
    email: Optional[str] = None
    phone: Optional[str] = None
    gstin: Optional[str] = None
    address: Optional[str] = None
    contract_value: int = 0
    billing: str = "Monthly"
    contract_start: Optional[str] = None
    contract_end: Optional[str] = None
    status: str = "active"
    rating: int = 0
    docs: int = 0
    contract_url: Optional[str] = None
    notes: Optional[str] = None


@router.post("/vendors")
def create_vendor(
    data: VendorRequest,
    current_user: User = Depends(_hr_required),
    db: Session = Depends(get_db),
):
    v = Vendor(**data.model_dump())
    db.add(v)
    db.commit()
    db.refresh(v)
    return {"id": v.id, "name": v.name}


@router.patch("/vendors/{vendor_id}")
def update_vendor(
    vendor_id: int,
    data: VendorRequest,
    current_user: User = Depends(_hr_required),
    db: Session = Depends(get_db),
):
    v = db.query(Vendor).filter(Vendor.id == vendor_id).first()
    if not v:
        raise HTTPException(status_code=404, detail="Vendor not found")
    for field, value in data.model_dump(exclude_unset=True).items():
        setattr(v, field, value)
    db.commit()
    return {"status": "updated"}


@router.delete("/vendors/{vendor_id}")
def delete_vendor(
    vendor_id: int,
    current_user: User = Depends(_hr_required),
    db: Session = Depends(get_db),
):
    v = db.query(Vendor).filter(Vendor.id == vendor_id).first()
    if not v:
        raise HTTPException(status_code=404, detail="Vendor not found")
    db.delete(v)
    db.commit()
    return {"status": "deleted"}


@router.post("/vendors/{vendor_id}/upload-contract")
async def upload_vendor_contract(
    vendor_id: int,
    file: UploadFile = File(...),
    current_user: User = Depends(_hr_required),
    db: Session = Depends(get_db),
):
    v = db.query(Vendor).filter(Vendor.id == vendor_id).first()
    if not v:
        raise HTTPException(status_code=404, detail="Vendor not found")

    data = await file.read()
    if len(data) > 10 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="File too large (max 10 MB)")

    allowed = {"application/pdf": "pdf", "image/jpeg": "jpg", "image/jpg": "jpg", "image/png": "png"}
    ext = allowed.get((file.content_type or "").lower())
    if not ext:
        raise HTTPException(status_code=400, detail="Only PDF, JPG and PNG files are allowed")

    from app.core.storage import upload_file as _upload
    import uuid as _uuid
    object_name = f"vendor-contracts/{vendor_id}/{_uuid.uuid4().hex[:8]}.{ext}"
    url = _upload(object_name, data, file.content_type)
    v.contract_url = url
    db.commit()
    return {"contract_url": url}


# ─────────────────────────────────────────────────────────────
# HOLIDAY MANAGEMENT
# ─────────────────────────────────────────────────────────────

class HolidayRequest(BaseModel):
    name: str
    date: str          # YYYY-MM-DD
    type: str = "National Holiday"
    year: int


@router.get("/holidays")
def list_holidays(
    year: Optional[int] = Query(None),
    current_user: User = Depends(_hr_required),
    db: Session = Depends(get_db),
):
    from datetime import datetime as _dt
    y = year or _dt.now().year
    holidays = db.query(Holiday).filter(Holiday.year == y).order_by(Holiday.date).all()
    return [{"id": h.id, "name": h.name, "date": h.date, "type": h.type, "year": h.year} for h in holidays]


@router.post("/holidays")
def create_holiday(
    payload: HolidayRequest,
    current_user: User = Depends(_hr_required),
    db: Session = Depends(get_db),
):
    h = Holiday(name=payload.name, date=payload.date, type=payload.type, year=payload.year)
    db.add(h)
    db.commit()
    db.refresh(h)
    return {"id": h.id, "name": h.name, "date": h.date, "type": h.type, "year": h.year}


@router.put("/holidays/{holiday_id}")
def update_holiday(
    holiday_id: int,
    payload: HolidayRequest,
    current_user: User = Depends(_hr_required),
    db: Session = Depends(get_db),
):
    h = db.query(Holiday).filter(Holiday.id == holiday_id).first()
    if not h:
        raise HTTPException(status_code=404, detail="Holiday not found")
    h.name = payload.name
    h.date = payload.date
    h.type = payload.type
    h.year = payload.year
    db.commit()
    return {"id": h.id, "name": h.name, "date": h.date, "type": h.type, "year": h.year}


@router.delete("/holidays/{holiday_id}")
def delete_holiday(
    holiday_id: int,
    current_user: User = Depends(_hr_required),
    db: Session = Depends(get_db),
):
    h = db.query(Holiday).filter(Holiday.id == holiday_id).first()
    if not h:
        raise HTTPException(status_code=404, detail="Holiday not found")
    db.delete(h)
    db.commit()
    return {"message": "Holiday deleted"}
