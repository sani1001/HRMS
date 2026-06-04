from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from datetime import date, datetime, timezone
from typing import Optional
from pydantic import BaseModel

from app.core.database import get_db
from app.api.dependencies.auth import get_current_user
from app.core.email import (
    send_email,
    new_leave_request_email_html,
    leave_manager_notify_html,
    leave_pm_action_html,
)
from app.models.user import User
from app.models.leave import Leave
from app.models.leave_balance import LeaveBalance

router = APIRouter()

CASUAL_LEAVE_TOTAL = 5
SICK_LEAVE_TOTAL = 5
PAID_LEAVE_TOTAL = 12          # max earned leaves per year (1 per month)
PROBATION_MONTHS = 6           # earned leave unlocks after this many months

# Leave types that consume a balance bucket
# lop/unpaid is intentionally excluded — no balance deducted
_BALANCE_MAP: dict[str, tuple[str, str]] = {
    "casual":  ("casual_total",  "casual_used"),
    "sick":    ("sick_total",    "sick_used"),
    "earned":  ("paid_total",    "paid_used"),
    "paid":    ("paid_total",    "paid_used"),
}

MAX_EARNED_CARRY_FORWARD = 15  # max days that can be carried forward


def _get_joining_date(user: User, db: Session):
    """Return the employee's joining date (from profile or account creation)."""
    from app.models.employee_profile import EmployeeProfile
    from datetime import date as _date
    profile = db.query(EmployeeProfile).filter(EmployeeProfile.user_id == user.id).first()
    if profile and getattr(profile, 'date_of_joining', None):
        try:
            return _date.fromisoformat(str(profile.date_of_joining))
        except Exception:
            pass
    if user.created_at:
        created = user.created_at
        return created.date() if hasattr(created, 'date') else None
    return None


def _earned_leave_for_year(user: User, year: int, db: Session) -> int:
    """
    1 earned leave per month after PROBATION_MONTHS of service.
    For past years: full entitlement based on when probation ended.
    For current year: accrued up to today's month (so balance grows monthly).
    """
    joining_date = _get_joining_date(user, db)
    if not joining_date:
        return 0

    # When does probation end?
    prob_month = joining_date.month + PROBATION_MONTHS
    prob_year = joining_date.year
    if prob_month > 12:
        prob_month -= 12
        prob_year += 1

    if prob_year > year:
        return 0  # Probation not completed by this year

    today = datetime.now(timezone.utc).date()

    if year < today.year:
        # Past year — full entitlement (probation done)
        if prob_year < year:
            return PAID_LEAVE_TOTAL        # Full 12 leaves
        # Probation ended mid-year: count months from probation end to December
        months = 12 - prob_month + 1
        return min(PAID_LEAVE_TOTAL, max(1, months))
    else:
        # Current year — accrue 1 per month up to today
        start_month = 1 if prob_year < year else prob_month
        months_accrued = max(0, today.month - start_month + 1)
        return min(PAID_LEAVE_TOTAL, months_accrued)


def _years_of_service(user: User, db: Session = None) -> float:
    # Prefer explicit joining date set by HR
    if db:
        from app.models.employee_profile import EmployeeProfile
        profile = db.query(EmployeeProfile).filter(EmployeeProfile.user_id == user.id).first()
        if profile and profile.date_of_joining:
            try:
                from datetime import date as _date
                joining = _date.fromisoformat(str(profile.date_of_joining))
                return (datetime.now(timezone.utc).date() - joining).days / 365.25
            except Exception:
                pass
    # Fallback: account creation date
    if not user.created_at:
        return 0.0
    now = datetime.now(timezone.utc)
    created = user.created_at
    if created.tzinfo is None:
        created = created.replace(tzinfo=timezone.utc)
    return (now - created).total_seconds() / (365.25 * 86400)


def get_or_create_balance(user: User, year: int, db: Session) -> LeaveBalance:
    casual_total = CASUAL_LEAVE_TOTAL          # flat 5 for all employees, no proration
    earned_total = _earned_leave_for_year(user, year, db)

    balance = db.query(LeaveBalance).filter(
        LeaveBalance.user_id == user.id,
        LeaveBalance.year == year,
    ).first()

    if not balance:
        # Carry forward unused earned leaves from previous year
        carry_forward = 0
        if earned_total > 0:
            prev = db.query(LeaveBalance).filter(
                LeaveBalance.user_id == user.id,
                LeaveBalance.year == year - 1,
            ).first()
            if prev:
                unused = max(0, prev.paid_total - prev.paid_used)
                carry_forward = min(unused, MAX_EARNED_CARRY_FORWARD)
        balance = LeaveBalance(
            user_id=user.id, year=year,
            casual_total=casual_total, casual_used=0,
            sick_total=SICK_LEAVE_TOTAL, sick_used=0,
            paid_total=earned_total + carry_forward, paid_used=0,
        )
        db.add(balance)
        db.commit()
        db.refresh(balance)
    else:
        changed = False
        if balance.casual_total != casual_total:
            balance.casual_total = casual_total
            changed = True
        if balance.sick_total != SICK_LEAVE_TOTAL:
            balance.sick_total = SICK_LEAVE_TOTAL
            changed = True
        # Always sync earned total — grows monthly, never shrink below what's used
        new_paid = max(balance.paid_used, earned_total)
        if balance.paid_total != new_paid:
            balance.paid_total = new_paid
            changed = True
        if changed:
            db.commit()
            db.refresh(balance)
    return balance


def _balance_dict(balance: LeaveBalance) -> dict:
    casual_remaining = balance.casual_total - balance.casual_used
    sick_remaining = balance.sick_total - balance.sick_used
    paid_remaining = balance.paid_total - balance.paid_used
    return {
        "year": balance.year,
        "casual_total": balance.casual_total,
        "casual_used": balance.casual_used,
        "casual_remaining": casual_remaining,
        "sick_total": balance.sick_total,
        "sick_used": balance.sick_used,
        "sick_remaining": sick_remaining,
        "paid_total": balance.paid_total,
        "paid_used": balance.paid_used,
        "paid_remaining": paid_remaining,
        "casual": {"total": balance.casual_total, "used": balance.casual_used, "remaining": casual_remaining},
        "sick": {"total": balance.sick_total, "used": balance.sick_used, "remaining": sick_remaining},
        "paid": {"total": balance.paid_total, "used": balance.paid_used, "remaining": paid_remaining},
    }


def _find_manager_and_pm(user_id: int, db: Session) -> tuple:
    """Walk up the manager chain. Returns (immediate_manager, nearest_project_manager)."""
    from app.models.employee_profile import EmployeeProfile
    immediate: User | None = None
    pm: User | None = None
    current_id = user_id
    visited: set = set()
    for _ in range(10):
        if current_id in visited:
            break
        visited.add(current_id)
        profile = db.query(EmployeeProfile).filter(EmployeeProfile.user_id == current_id).first()
        if not profile or not profile.manager_id:
            break
        manager = db.query(User).filter(User.id == profile.manager_id).first()
        if not manager:
            break
        if immediate is None:
            immediate = manager
        if manager.role in ("project_manager", "product_owner") and pm is None:
            pm = manager
            break
        current_id = manager.id
    return immediate, pm


class LeaveRequest(BaseModel):
    leave_type: str = "casual"
    start_date: str
    end_date: str
    specific_dates: Optional[list[str]] = None  # individual working days selected
    reason: Optional[str] = None


@router.get("/holidays")
def get_holidays(
    year: int = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    from app.models.holiday import Holiday
    from datetime import datetime as _dt
    y = year or _dt.now().year
    holidays = db.query(Holiday).filter(Holiday.year == y).order_by(Holiday.date).all()
    return [{"id": h.id, "name": h.name, "date": h.date, "type": h.type, "year": h.year} for h in holidays]


@router.get("/balance")
def get_balance(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    year = datetime.now().year
    balance = get_or_create_balance(current_user, year, db)
    return _balance_dict(balance)


@router.get("/my")
def my_leaves(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    leaves = (
        db.query(Leave)
        .filter(Leave.user_id == current_user.id)
        .order_by(Leave.id.desc())
        .all()
    )
    return [
        {
            "id": lv.id,
            "leave_type": lv.leave_type,
            "start_date": lv.start_date.isoformat(),
            "end_date": lv.end_date.isoformat(),
            "reason": lv.reason,
            "status": lv.status,
            "days": lv.working_days if lv.working_days else (lv.end_date - lv.start_date).days + 1,
        }
        for lv in leaves
    ]


@router.post("/")
def apply_leave(
    data: LeaveRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        start = date.fromisoformat(data.start_date)
        end = date.fromisoformat(data.end_date)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid date format")
    if end < start:
        raise HTTPException(status_code=400, detail="End date must be on or after start date")

    if data.specific_dates:
        # Validate no weekends in the submitted list
        for ds in data.specific_dates:
            d_obj = date.fromisoformat(ds)
            if d_obj.weekday() >= 5:
                raise HTTPException(status_code=400, detail=f"{ds} is a weekend and cannot be taken as leave")
        days = len(data.specific_dates)
    else:
        # Fallback: count working days in range
        days = sum(1 for i in range((end - start).days + 1)
                   if (start.toordinal() + i) % 7 not in (5, 6))  # 5=Sat, 6=Sun
        days = max(days, 1)
    leave_type = data.leave_type.lower()

    # Check and deduct balance for tracked leave types
    if leave_type in _BALANCE_MAP:
        balance = get_or_create_balance(current_user, start.year, db)
        total_field, used_field = _BALANCE_MAP[leave_type]
        total = getattr(balance, total_field)
        used = getattr(balance, used_field)
        remaining = total - used
        if total == 0:
            if leave_type in ("paid", "earned"):
                detail = "Paid leave is not available yet. It is granted after completing 1 year of service."
            else:
                detail = f"{leave_type.title()} leave is not available."
            raise HTTPException(
                status_code=400,
                detail=detail,
            )
        if days > remaining:
            if remaining <= 0:
                raise HTTPException(
                    status_code=400,
                    detail=f"Your {leave_type} leave balance is exhausted. You have 0 days remaining.",
                )
            raise HTTPException(
                status_code=400,
                detail=f"Insufficient balance. You requested {days} day(s) but only {remaining} {leave_type} day(s) remain.",
            )
        setattr(balance, used_field, used + days)
        db.commit()

    lv = Leave(
        user_id=current_user.id,
        leave_type=leave_type,
        start_date=start,
        end_date=end,
        working_days=days,
        reason=data.reason,
        status="pending",
    )
    db.add(lv)
    db.commit()
    db.refresh(lv)

    employee_name = f"{current_user.first_name} {current_user.last_name}"
    immediate_manager, pm = _find_manager_and_pm(current_user.id, db)

    if pm:
        # Notify immediate manager (FYI only)
        if immediate_manager and immediate_manager.email and immediate_manager.id != pm.id:
            send_email(
                immediate_manager.email,
                f"Leave Request — {employee_name} (FYI)",
                leave_manager_notify_html(employee_name, leave_type, start.isoformat(), end.isoformat(), days, data.reason),
            )
        # Notify PM — action required
        send_email(
            pm.email,
            f"Leave Approval Required — {employee_name}",
            leave_pm_action_html(employee_name, leave_type, start.isoformat(), end.isoformat(), days, data.reason),
        )
    else:
        # No PM in chain — notify HR directly (fallback)
        hr_users = db.query(User).filter(
            User.role.in_(("hr", "product_owner")),
            User.is_active == True,  # noqa: E712
        ).all()
        html = new_leave_request_email_html(
            employee_name, leave_type,
            start.isoformat(), end.isoformat(),
            days, data.reason,
        )
        for hr in hr_users:
            send_email(hr.email, f"New Leave Request — {employee_name}", html)

    return {
        "id": lv.id,
        "leave_type": lv.leave_type,
        "start_date": lv.start_date.isoformat(),
        "end_date": lv.end_date.isoformat(),
        "status": lv.status,
    }


@router.delete("/{leave_id}")
def cancel_leave(
    leave_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    lv = db.query(Leave).filter(Leave.id == leave_id, Leave.user_id == current_user.id).first()
    if not lv:
        raise HTTPException(status_code=404, detail="Leave not found")
    if lv.status not in ("pending", "pm_approved"):
        raise HTTPException(status_code=400, detail="Only pending or PM-approved leaves can be cancelled")

    # Restore balance
    leave_type = lv.leave_type.lower()
    if leave_type in _BALANCE_MAP:
        balance = db.query(LeaveBalance).filter(
            LeaveBalance.user_id == current_user.id,
            LeaveBalance.year == lv.start_date.year,
        ).first()
        if balance:
            _, used_field = _BALANCE_MAP[leave_type]
            days = lv.working_days if lv.working_days else (lv.end_date - lv.start_date).days + 1
            setattr(balance, used_field, max(0, getattr(balance, used_field) - days))

    db.delete(lv)
    db.commit()
    return {"status": "cancelled"}
