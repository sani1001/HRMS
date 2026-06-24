"""
Leave Service — balance management, application, cancellation.
Contains all shared constants imported by hr_service and pm_service.
"""

from datetime import date, datetime, timezone
from typing import Optional

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.user import User
from app.models.leave import Leave
from app.models.leave_balance import LeaveBalance

CASUAL_LEAVE_TOTAL = 5          # post-probation
SICK_LEAVE_TOTAL = 5            # post-probation
PAID_LEAVE_TOTAL = 12
PROBATION_MONTHS = 6
CASUAL_PROBATION = 3            # during probation
SICK_PROBATION = 2              # during probation
MATERNITY_MAX_DAYS = 180        # 6 months paid (female employees)
PATERNITY_MAX_DAYS = 3          # male employees

_BALANCE_MAP: dict[str, tuple[str, str]] = {
    "casual":   ("casual_total",   "casual_used"),
    "sick":     ("sick_total",     "sick_used"),
    "earned":   ("paid_total",     "paid_used"),
    "paid":     ("paid_total",     "paid_used"),
    "floating": ("floating_total", "floating_used"),
}

FLOATING_HOLIDAY_TOTAL = 2


def get_joining_date(user: User, db: Session):
    from app.models.employee_profile import EmployeeProfile
    profile = db.query(EmployeeProfile).filter(EmployeeProfile.user_id == user.id).first()
    if profile and getattr(profile, "date_of_joining", None):
        try:
            return date.fromisoformat(str(profile.date_of_joining))
        except Exception:
            pass
    if user.created_at:
        created = user.created_at
        return created.date() if hasattr(created, "date") else None
    return None


def get_probation_end(joining_date: date) -> date:
    import calendar as _cal
    month = joining_date.month + PROBATION_MONTHS
    year = joining_date.year
    if month > 12:
        month -= 12
        year += 1
    last_day = _cal.monthrange(year, month)[1]
    return date(year, month, min(joining_date.day, last_day))


def is_on_probation(user: User, db: Session) -> bool:
    joining_date = get_joining_date(user, db)
    if not joining_date:
        return False
    return date.today() < get_probation_end(joining_date)


def _prorata(annual_quota: int, confirmation_date: date, year: int) -> int:
    """Policy Rule D: round(annual_quota * remaining_months / 12)
    remaining_months = full months from confirmation month through Dec 31."""
    if confirmation_date.year > year:
        return 0
    if confirmation_date.year < year:
        return annual_quota
    remaining_months = 12 - confirmation_date.month + 1
    return round(annual_quota * remaining_months / 12)


def earned_leave_for_year(user: User, year: int, db: Session) -> int:
    joining_date = get_joining_date(user, db)
    if not joining_date:
        return 0
    confirmation_date = get_probation_end(joining_date)
    return _prorata(PAID_LEAVE_TOTAL, confirmation_date, year)


def get_or_create_balance(user: User, year: int, db: Session) -> LeaveBalance:
    on_probation = is_on_probation(user, db)
    if on_probation:
        casual_total = CASUAL_PROBATION
        sick_total = SICK_PROBATION
        earned_total = 0   # Earned leave is not granted until probation is completed
    else:
        # Once probation is complete, casual/sick jump straight to the full
        # annual entitlement — pro-rating these the same way earned leave is
        # pro-rated could make the post-probation total smaller than the
        # probation total, which makes no sense. Only earned leave is pro-rated.
        casual_total = CASUAL_LEAVE_TOTAL
        sick_total = SICK_LEAVE_TOTAL
        earned_total = earned_leave_for_year(user, year, db)
    balance = db.query(LeaveBalance).filter(
        LeaveBalance.user_id == user.id,
        LeaveBalance.year == year,
    ).first()
    if not balance:
        # Carry-forward is independent of this year's fresh accrual — even an
        # employee on probation this year (earned_total forced to 0) should
        # still receive whatever unused earned leave they already had banked
        # from last year.
        carry_forward = 0
        prev = db.query(LeaveBalance).filter(
            LeaveBalance.user_id == user.id,
            LeaveBalance.year == year - 1,
        ).first()
        if prev:
            carry_forward = max(0, prev.paid_total - prev.paid_used)
        balance = LeaveBalance(
            user_id=user.id, year=year,
            casual_total=casual_total, casual_used=0,
            sick_total=sick_total, sick_used=0,
            paid_total=earned_total + carry_forward, paid_used=0,
            paid_carry_forward=carry_forward,
            floating_total=FLOATING_HOLIDAY_TOTAL, floating_used=0,
        )
        db.add(balance)
        db.commit()
        db.refresh(balance)
    else:
        changed = False
        # Keep casual/sick totals in sync with current probation status (e.g. when
        # an employee transitions out of probation, or date_of_joining is corrected
        # after the balance row was first created with stale totals).
        if balance.casual_total != casual_total:
            balance.casual_total = casual_total
            changed = True
        if balance.sick_total != sick_total:
            balance.sick_total = sick_total
            changed = True
        carry_forward = getattr(balance, "paid_carry_forward", 0) or 0
        new_paid = max(balance.paid_used, earned_total + carry_forward)
        if balance.paid_total != new_paid:
            balance.paid_total = new_paid
            changed = True
        if changed:
            db.commit()
            db.refresh(balance)
    return balance


def balance_dict(balance: LeaveBalance, user: "User | None" = None, db: "Session | None" = None) -> dict:
    casual_remaining = balance.casual_total - balance.casual_used
    sick_remaining = balance.sick_total - balance.sick_used
    paid_remaining = balance.paid_total - balance.paid_used
    paid_carry_forward = getattr(balance, "paid_carry_forward", 0) or 0
    floating_total = getattr(balance, "floating_total", FLOATING_HOLIDAY_TOTAL)
    floating_used = getattr(balance, "floating_used", 0)
    floating_remaining = floating_total - floating_used

    # Maternity / paternity: compute used days from actual leave records this year
    maternity_used = 0
    paternity_used = 0
    if user and db:
        year_leaves = db.query(Leave).filter(
            Leave.user_id == user.id,
            Leave.status.in_(["pending", "approved", "pm_approved"]),
        ).all()
        for lv in year_leaves:
            if lv.start_date.year == balance.year:
                if lv.leave_type == "maternity":
                    maternity_used += lv.working_days or 0
                elif lv.leave_type == "paternity":
                    paternity_used += lv.working_days or 0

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
        "paid_carry_forward": paid_carry_forward,
        "floating_total": floating_total,
        "floating_used": floating_used,
        "floating_remaining": floating_remaining,
        "maternity_total": MATERNITY_MAX_DAYS,
        "maternity_used": maternity_used,
        "maternity_remaining": max(0, MATERNITY_MAX_DAYS - maternity_used),
        "paternity_total": PATERNITY_MAX_DAYS,
        "paternity_used": paternity_used,
        "paternity_remaining": max(0, PATERNITY_MAX_DAYS - paternity_used),
        "casual":   {"total": balance.casual_total, "used": balance.casual_used, "remaining": casual_remaining},
        "sick":     {"total": balance.sick_total,   "used": balance.sick_used,   "remaining": sick_remaining},
        "paid":     {"total": balance.paid_total,   "used": balance.paid_used,   "remaining": paid_remaining},
        "floating": {"total": floating_total,       "used": floating_used,       "remaining": floating_remaining},
    }


def find_manager_and_pm(user_id: int, db: Session) -> tuple:
    from app.models.employee_profile import EmployeeProfile
    immediate = None
    pm = None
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


def list_my_leaves(user_id: int, db: Session) -> list:
    leaves = db.query(Leave).filter(Leave.user_id == user_id).order_by(Leave.id.desc()).all()
    return [
        {
            "id": lv.id,
            "leave_type": lv.leave_type,
            "start_date": lv.start_date.isoformat(),
            "end_date": lv.end_date.isoformat(),
            "reason": lv.reason,
            "destination": getattr(lv, "destination", None),
            "status": lv.status,
            "days": lv.working_days if lv.working_days else (lv.end_date - lv.start_date).days + 1,
        }
        for lv in leaves
    ]


def apply_leave(
    user: User,
    leave_type: str,
    start_date: str,
    end_date: str,
    specific_dates: Optional[list],
    reason: Optional[str],
    db: Session,
    destination: Optional[str] = None,
    document_url: Optional[str] = None,
) -> Leave:
    try:
        start = date.fromisoformat(start_date)
        end = date.fromisoformat(end_date)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid date format")
    if end < start:
        raise HTTPException(status_code=400, detail="End date must be on or after start date")

    if specific_dates:
        for ds in specific_dates:
            d_obj = date.fromisoformat(ds)
            if d_obj.weekday() >= 5:
                raise HTTPException(status_code=400, detail=f"{ds} is a weekend and cannot be taken as leave")
        days = len(specific_dates)
    else:
        days = sum(1 for i in range((end - start).days + 1)
                   if (start.toordinal() + i) % 7 not in (5, 6))
        days = max(days, 1)

    leave_type_lower = leave_type.lower()

    # Maternity / paternity day limits (policy: female=180 days, male=3 days)
    if leave_type_lower == "maternity" and days > MATERNITY_MAX_DAYS:
        raise HTTPException(status_code=400, detail=f"Maternity leave cannot exceed {MATERNITY_MAX_DAYS} days per policy.")
    if leave_type_lower == "paternity" and days > PATERNITY_MAX_DAYS:
        raise HTTPException(status_code=400, detail=f"Paternity leave cannot exceed {PATERNITY_MAX_DAYS} days per policy.")
    if leave_type_lower == "maternity" and not document_url:
        raise HTTPException(status_code=400, detail="A medical document is required to apply for maternity leave.")

    # Floating holiday: validate that HR has marked this date as a floating holiday
    if leave_type_lower == "floating":
        if days != 1:
            raise HTTPException(status_code=400, detail="Floating holiday leave must be for a single day.")
        from app.models.holiday import Holiday
        holiday_date = (specific_dates[0] if specific_dates else start_date)
        floating_holiday = db.query(Holiday).filter(
            Holiday.date == holiday_date,
            Holiday.is_floating == True,  # noqa: E712
        ).first()
        if not floating_holiday:
            raise HTTPException(
                status_code=400,
                detail="The selected date is not a floating holiday. Please choose from the floating holiday list.",
            )

    if leave_type_lower in _BALANCE_MAP:
        balance = get_or_create_balance(user, start.year, db)
        total_field, used_field = _BALANCE_MAP[leave_type_lower]
        total = getattr(balance, total_field)
        used = getattr(balance, used_field)
        remaining = total - used
        if total == 0:
            if leave_type_lower in ("paid", "earned"):
                detail = "Earned leave is not available yet. It is granted after completing your 6-month probation period."
            else:
                detail = f"{leave_type_lower.title()} leave is not available."
            raise HTTPException(status_code=400, detail=detail)
        if days > remaining:
            if remaining <= 0:
                raise HTTPException(
                    status_code=400,
                    detail=f"Your {leave_type_lower} leave balance is exhausted. You have 0 days remaining.",
                )
            raise HTTPException(
                status_code=400,
                detail=f"Insufficient balance. You requested {days} day(s) but only {remaining} {leave_type_lower} day(s) remain.",
            )
        setattr(balance, used_field, used + days)
        db.commit()

    lv = Leave(
        user_id=user.id,
        leave_type=leave_type_lower,
        start_date=start,
        end_date=end,
        working_days=days,
        reason=reason,
        destination=destination,
        document_url=document_url,
        status="pending",
    )
    db.add(lv)
    db.commit()
    db.refresh(lv)
    return lv


def restore_leave_balance(lv: Leave, db: Session) -> None:
    leave_type = lv.leave_type.lower()
    if leave_type not in _BALANCE_MAP:
        return
    balance = db.query(LeaveBalance).filter(
        LeaveBalance.user_id == lv.user_id,
        LeaveBalance.year == lv.start_date.year,
    ).first()
    if balance:
        _, used_field = _BALANCE_MAP[leave_type]
        days = lv.working_days if lv.working_days else (lv.end_date - lv.start_date).days + 1
        setattr(balance, used_field, max(0, getattr(balance, used_field) - days))
        db.commit()


def cancel_leave(leave_id: int, user_id: int, db: Session) -> dict:
    lv = db.query(Leave).filter(Leave.id == leave_id, Leave.user_id == user_id).first()
    if not lv:
        raise HTTPException(status_code=404, detail="Leave not found")
    if lv.status not in ("pending", "pm_approved"):
        raise HTTPException(status_code=400, detail="Only pending or PM-approved leaves can be cancelled")
    restore_leave_balance(lv, db)
    db.delete(lv)
    db.commit()
    return {"status": "cancelled"}


def get_holidays(year: int, db: Session) -> list:
    from app.models.holiday import Holiday
    holidays = db.query(Holiday).filter(Holiday.year == year).order_by(Holiday.date).all()
    return [{"id": h.id, "name": h.name, "date": h.date, "type": h.type, "year": h.year, "is_floating": bool(h.is_floating)} for h in holidays]
