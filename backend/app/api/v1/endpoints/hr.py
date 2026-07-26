from fastapi import APIRouter, Depends, HTTPException, Query, UploadFile, File, Form
from sqlalchemy.orm import Session
from typing import Optional
from pydantic import BaseModel

from app.core.database import get_db
from app.api.dependencies.auth import get_current_user
from app.models.user import User
from app.services import hr_service

router = APIRouter()

HR_ROLES = ("hr", "product_owner")


def _hr_required(current_user: User = Depends(get_current_user)) -> User:
    if current_user.role not in HR_ROLES:
        raise HTTPException(status_code=403, detail="HR access required")
    return current_user


# ── DASHBOARD ─────────────────────────────────────────────────────────────

@router.get("/dashboard")
def hr_dashboard(current_user: User = Depends(_hr_required), db: Session = Depends(get_db)):
    return hr_service.get_hr_dashboard(db)


# ── EMPLOYEE MANAGEMENT ───────────────────────────────────────────────────

@router.get("/employees")
def list_employees(
    search: Optional[str] = Query(None),
    department: Optional[str] = Query(None),
    role: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    current_user: User = Depends(_hr_required),
    db: Session = Depends(get_db),
):
    return hr_service.list_employees(db, search=search, department=department, role=role, status=status)


@router.get("/employees/{user_id}")
def get_employee(user_id: int, current_user: User = Depends(_hr_required), db: Session = Depends(get_db)):
    return hr_service.get_employee(user_id, db)


class EmployeeUpdateRequest(BaseModel):
    employee_id: Optional[str] = None
    first_name: Optional[str] = None
    last_name: Optional[str] = None
    role: Optional[str] = None
    department: Optional[str] = None
    designation: Optional[str] = None
    phone: Optional[str] = None
    date_of_birth: Optional[str] = None
    date_of_joining: Optional[str] = None
    manager_id: Optional[int] = None
    gender: Optional[str] = None
    work_location: Optional[str] = None


@router.patch("/employees/{user_id}")
def update_employee(
    user_id: int,
    data: EmployeeUpdateRequest,
    current_user: User = Depends(_hr_required),
    db: Session = Depends(get_db),
):
    return hr_service.update_employee(user_id, current_user, data.model_dump(exclude_unset=True), db)


@router.post("/employees/{user_id}/toggle-hold")
def toggle_hold(user_id: int, current_user: User = Depends(_hr_required), db: Session = Depends(get_db)):
    return hr_service.toggle_hold(user_id, db)


# ── LEAVE MANAGEMENT ──────────────────────────────────────────────────────
# Final approval — either HR or Admin can give it; whichever acts first wins.

def _hr_or_admin_required(current_user: User = Depends(get_current_user)) -> User:
    if current_user.role not in HR_ROLES and current_user.role != "admin":
        raise HTTPException(status_code=403, detail="HR or Admin access required")
    return current_user


@router.get("/leaves")
def list_leaves(
    status: Optional[str] = Query(None),
    current_user: User = Depends(_hr_or_admin_required),
    db: Session = Depends(get_db),
):
    return hr_service.list_hr_leaves(status, db)


@router.post("/leaves/{leave_id}/approve")
def approve_leave(leave_id: int, current_user: User = Depends(_hr_or_admin_required), db: Session = Depends(get_db)):
    return hr_service.approve_leave(leave_id, current_user, db)


@router.post("/leaves/{leave_id}/reject")
def reject_leave(leave_id: int, current_user: User = Depends(_hr_or_admin_required), db: Session = Depends(get_db)):
    return hr_service.reject_leave(leave_id, current_user, db)


# ── COMP OFF ──────────────────────────────────────────────────────────────

@router.get("/comp-off-requests")
def list_comp_off_requests(
    status: Optional[str] = Query(None),
    current_user: User = Depends(_hr_required),
    db: Session = Depends(get_db),
):
    from app.services.leave_service import list_comp_off_requests as _list
    return _list(status, db)


@router.post("/comp-off-requests/{request_id}/approve")
def approve_comp_off_request(request_id: int, current_user: User = Depends(_hr_required), db: Session = Depends(get_db)):
    from app.services.leave_service import approve_comp_off_request as _approve
    return _approve(request_id, current_user, db)


@router.post("/comp-off-requests/{request_id}/reject")
def reject_comp_off_request(request_id: int, current_user: User = Depends(_hr_required), db: Session = Depends(get_db)):
    from app.services.leave_service import reject_comp_off_request as _reject
    return _reject(request_id, current_user, db)


# ── LEAVE BALANCES ────────────────────────────────────────────────────────

@router.get("/leave-balances")
def list_leave_balances(
    year: Optional[int] = Query(None),
    current_user: User = Depends(_hr_required),
    db: Session = Depends(get_db),
):
    from datetime import datetime as _dt
    return hr_service.list_leave_balances(year or _dt.now().year, db)


@router.get("/leave-balances/{user_id}")
def get_employee_leave_balance(
    user_id: int,
    year: Optional[int] = Query(None),
    current_user: User = Depends(_hr_required),
    db: Session = Depends(get_db),
):
    from datetime import datetime as _dt
    return hr_service.get_employee_leave_balance(user_id, year or _dt.now().year, db)


@router.post("/leave-balances/carry-forward")
def carry_forward_leave_balances(
    year: Optional[int] = Query(None, description="Target year (defaults to current year)"),
    current_user: User = Depends(_hr_required),
    db: Session = Depends(get_db),
):
    from datetime import datetime as _dt
    return hr_service.carry_forward_leave_balances(year or _dt.now().year, db)


class BalanceAdjust(BaseModel):
    leave_type: str
    field: str
    value: int


@router.patch("/leave-balances/{user_id}/adjust")
def adjust_leave_balance(
    user_id: int,
    data: BalanceAdjust,
    year: Optional[int] = Query(None),
    current_user: User = Depends(_hr_required),
    db: Session = Depends(get_db),
):
    from datetime import datetime as _dt
    return hr_service.adjust_leave_balance(user_id, year or _dt.now().year, data.leave_type, data.field, data.value, db)


# ── CLAIMS ────────────────────────────────────────────────────────────────

@router.get("/claims")
def list_claims(
    status: Optional[str] = Query(None),
    current_user: User = Depends(_hr_required),
    db: Session = Depends(get_db),
):
    return hr_service.list_hr_claims(status, db)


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
    return hr_service.update_claim_status(claim_id, data.status, db)


# ── EXIT FORMALITY ────────────────────────────────────────────────────────

@router.get("/exit")
def list_resignations(current_user: User = Depends(_hr_required), db: Session = Depends(get_db)):
    from app.services import resignation_service
    return resignation_service.list_all(db)


@router.post("/exit/{resignation_id}/accept")
def accept_resignation_hr(
    resignation_id: int, current_user: User = Depends(_hr_required), db: Session = Depends(get_db)
):
    from app.services import resignation_service
    return resignation_service.hr_approve_resignation(resignation_id, db)


@router.post("/exit/{resignation_id}/reject")
def reject_resignation(
    resignation_id: int, current_user: User = Depends(_hr_required), db: Session = Depends(get_db)
):
    from app.services import resignation_service
    return resignation_service.hr_reject_resignation(resignation_id, db)


# ── ATTENDANCE ────────────────────────────────────────────────────────────

@router.get("/attendance/daily")
def get_daily_attendance(
    date: Optional[str] = Query(None),
    current_user: User = Depends(_hr_required),
    db: Session = Depends(get_db),
):
    from datetime import datetime, timezone, timedelta
    _IST = timezone(timedelta(hours=5, minutes=30))
    target = date or datetime.now(_IST).strftime("%Y-%m-%d")
    return hr_service.get_daily_attendance(db, target)


class MarkAttendanceRequest(BaseModel):
    user_id: int
    date: str
    status: str
    work_mode: Optional[str] = None  # 'wfh' | 'wfo' — required when status is 'present'


@router.post("/attendance/mark")
def mark_attendance(
    data: MarkAttendanceRequest,
    current_user: User = Depends(_hr_required),
    db: Session = Depends(get_db),
):
    return hr_service.mark_attendance(db, data.user_id, data.date, data.status, data.work_mode)


class EditAttendanceTimesRequest(BaseModel):
    date: str
    punch_in: Optional[str] = None   # "HH:MM" in IST, or None to clear
    punch_out: Optional[str] = None  # "HH:MM" in IST, or None to clear


@router.patch("/attendance/{user_id}/edit-times")
def edit_attendance_times(
    user_id: int,
    data: EditAttendanceTimesRequest,
    current_user: User = Depends(_hr_required),
    db: Session = Depends(get_db),
):
    return hr_service.set_attendance_times(db, user_id, data.date, data.punch_in, data.punch_out, current_user)


@router.get("/attendance/export-monthly")
def export_monthly_attendance(
    year: int = Query(...),
    month: int = Query(..., ge=1, le=12),
    current_user: User = Depends(_hr_required),
    db: Session = Depends(get_db),
):
    import calendar
    from fastapi.responses import StreamingResponse
    buf = hr_service.export_monthly_attendance_report(year, month, db)
    filename = f"Attendance_{calendar.month_name[month]}_{year}.xlsx"
    return StreamingResponse(
        buf,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


# ── SALARY MANAGEMENT ─────────────────────────────────────────────────────

@router.get("/salary/slips")
def list_all_slips(
    year: Optional[int] = Query(None),
    month: Optional[int] = Query(None),
    current_user: User = Depends(_hr_required),
    db: Session = Depends(get_db),
):
    return hr_service.list_all_slips(year, month, db)


@router.patch("/salary/slips/{slip_id}/publish")
def toggle_publish(slip_id: int, current_user: User = Depends(_hr_required), db: Session = Depends(get_db)):
    return hr_service.publish_slip(slip_id, db)


@router.post("/salary/slips/{slip_id}/upload-pdf")
async def upload_slip_pdf(
    slip_id: int,
    file: UploadFile = File(...),
    current_user: User = Depends(_hr_required),
    db: Session = Depends(get_db),
):
    data = await file.read()
    return hr_service.upload_slip_pdf(slip_id, data, file.content_type or "", db)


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
    data = await file.read()
    fields = {
        "employee_code": employee_code, "pan": pan, "aadhar": aadhar, "uan": uan,
        "basic": basic, "hra": hra, "food_allowance": food_allowance, "lta": lta,
        "conveyance": conveyance, "special_allowance": special_allowance,
        "provident_fund": provident_fund, "professional_tax": professional_tax,
        "income_tax": income_tax, "advance_loan": advance_loan,
        "other_deduction": other_deduction,
    }
    return hr_service.upload_new_slip(user_id, month, year, data, file.content_type or "", fields, db)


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
    fields = {
        "employee_code": employee_code, "pan": pan, "aadhar": aadhar, "uan": uan,
        "basic": basic, "hra": hra, "food_allowance": food_allowance, "lta": lta,
        "conveyance": conveyance, "special_allowance": special_allowance,
        "provident_fund": provident_fund, "professional_tax": professional_tax,
        "income_tax": income_tax, "advance_loan": advance_loan,
        "other_deduction": other_deduction,
    }
    return hr_service.update_slip_details(slip_id, fields, db)


@router.delete("/salary/slips/{slip_id}", status_code=204)
def delete_salary_slip(slip_id: int, current_user: User = Depends(_hr_required), db: Session = Depends(get_db)):
    hr_service.delete_salary_slip(slip_id, db)


# ── RECRUITMENT ───────────────────────────────────────────────────────────

class JobOpeningRequest(BaseModel):
    title: str
    department: Optional[str] = None
    location: Optional[str] = None
    job_type: str = "full_time"
    description: Optional[str] = None
    requirements: Optional[str] = None
    status: str = "open"
    positions: int = 1


@router.get("/recruitment/jobs")
def list_jobs(current_user: User = Depends(_hr_required), db: Session = Depends(get_db)):
    return hr_service.list_jobs(db)


@router.post("/recruitment/jobs")
def create_job(data: JobOpeningRequest, current_user: User = Depends(_hr_required), db: Session = Depends(get_db)):
    return hr_service.create_job(data.model_dump(), db)


@router.patch("/recruitment/jobs/{job_id}")
def update_job(job_id: int, data: JobOpeningRequest, current_user: User = Depends(_hr_required), db: Session = Depends(get_db)):
    return hr_service.update_job(job_id, data.model_dump(exclude_unset=True), db)


@router.delete("/recruitment/jobs/{job_id}")
def delete_job(job_id: int, current_user: User = Depends(_hr_required), db: Session = Depends(get_db)):
    return hr_service.delete_job(job_id, db)


@router.get("/recruitment/candidates")
def list_candidates(
    job_id: Optional[int] = Query(None),
    status: Optional[str] = Query(None),
    current_user: User = Depends(_hr_required),
    db: Session = Depends(get_db),
):
    return hr_service.list_candidates(job_id, status, db)


class CandidateRequest(BaseModel):
    job_opening_id: Optional[int] = None
    name: str
    email: Optional[str] = None
    phone: Optional[str] = None
    position: Optional[str] = None
    resume_url: Optional[str] = None
    status: str = "cv"
    source: Optional[str] = None
    offer_letter_released: bool = False
    expected_joining_date: Optional[str] = None
    notes: Optional[str] = None


@router.get("/recruitment/candidates/{candidate_id}")
def get_candidate(candidate_id: int, current_user: User = Depends(_hr_required), db: Session = Depends(get_db)):
    return hr_service.get_candidate(candidate_id, db)


@router.post("/recruitment/candidates")
def create_candidate(data: CandidateRequest, current_user: User = Depends(_hr_required), db: Session = Depends(get_db)):
    return hr_service.create_candidate(data.model_dump(), db)


@router.patch("/recruitment/candidates/{candidate_id}")
def update_candidate(candidate_id: int, data: CandidateRequest, current_user: User = Depends(_hr_required), db: Session = Depends(get_db)):
    return hr_service.update_candidate(candidate_id, data.model_dump(exclude_unset=True), db)


@router.delete("/recruitment/candidates/{candidate_id}")
def delete_candidate(candidate_id: int, current_user: User = Depends(_hr_required), db: Session = Depends(get_db)):
    return hr_service.delete_candidate(candidate_id, db)


@router.post("/recruitment/candidates/{candidate_id}/upload-cv")
async def upload_candidate_cv(
    candidate_id: int,
    file: UploadFile = File(...),
    current_user: User = Depends(_hr_required),
    db: Session = Depends(get_db),
):
    data = await file.read()
    return hr_service.upload_candidate_cv(candidate_id, data, db)


class InterviewerRequest(BaseModel):
    interviewer_id: Optional[int] = None
    interview_date: Optional[str] = None


@router.patch("/recruitment/candidates/{candidate_id}/interviewer")
def assign_interviewer(
    candidate_id: int, data: InterviewerRequest,
    current_user: User = Depends(_hr_required), db: Session = Depends(get_db),
):
    return hr_service.assign_interviewer(candidate_id, data.interviewer_id, data.interview_date, db)


class TransitionRequest(BaseModel):
    to_status: str
    email_to: str = ""
    email_subject: str = ""
    email_body: str = ""


@router.post("/recruitment/candidates/{candidate_id}/transition")
def transition_candidate(
    candidate_id: int, data: TransitionRequest,
    current_user: User = Depends(_hr_required), db: Session = Depends(get_db),
):
    return hr_service.transition_candidate(candidate_id, data.to_status, data.email_to, data.email_subject, data.email_body, db)


class RejectRequest(BaseModel):
    rating: int
    comment: str
    email_to: str = ""
    email_subject: str = ""
    email_body: str = ""


@router.post("/recruitment/candidates/{candidate_id}/reject")
def reject_candidate(
    candidate_id: int, data: RejectRequest,
    current_user: User = Depends(_hr_required), db: Session = Depends(get_db),
):
    return hr_service.reject_candidate(candidate_id, data.rating, data.comment, data.email_to, data.email_subject, data.email_body, db)


@router.post("/recruitment/candidates/{candidate_id}/offer")
async def send_offer(
    candidate_id: int,
    designation: str = Form(""),
    joining_date: str = Form(...),
    ctc: str = Form(""),
    manager: str = Form(""),
    email_to: str = Form(""),
    email_subject: str = Form(""),
    email_body: str = Form(""),
    file: Optional[UploadFile] = File(None),
    current_user: User = Depends(_hr_required),
    db: Session = Depends(get_db),
):
    file_data = await file.read() if file else None
    return hr_service.send_offer(candidate_id, designation, joining_date, ctc, manager, file_data, email_to, email_subject, email_body, db)


# ── VENDORS ───────────────────────────────────────────────────────────────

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


# ── HOLIDAYS ─────────────────────────────────────────────────────────────

class HolidayRequest(BaseModel):
    name: str
    date: str
    type: str = "National Holiday"
    year: int
    location: str


@router.get("/holidays")
def list_holidays(
    year: Optional[int] = Query(None),
    location: Optional[str] = Query(None),
    current_user: User = Depends(_hr_required),
    db: Session = Depends(get_db),
):
    from datetime import datetime as _dt
    return hr_service.list_hr_holidays(year or _dt.now().year, location, db)


@router.post("/holidays")
def create_holiday(payload: HolidayRequest, current_user: User = Depends(_hr_required), db: Session = Depends(get_db)):
    return hr_service.create_holiday(payload.name, payload.date, payload.type, payload.year, payload.location, db)


@router.put("/holidays/{holiday_id}")
def update_holiday(holiday_id: int, payload: HolidayRequest, current_user: User = Depends(_hr_required), db: Session = Depends(get_db)):
    return hr_service.update_holiday(holiday_id, payload.name, payload.date, payload.type, payload.year, payload.location, db)


@router.patch("/holidays/{holiday_id}/toggle-floating")
def toggle_floating_holiday(holiday_id: int, current_user: User = Depends(_hr_required), db: Session = Depends(get_db)):
    return hr_service.toggle_floating_holiday(holiday_id, db)


@router.delete("/holidays/{holiday_id}")
def delete_holiday(holiday_id: int, current_user: User = Depends(_hr_required), db: Session = Depends(get_db)):
    return hr_service.delete_holiday(holiday_id, db)


# ── FORM 16 ──────────────────────────────────────────────────────────────

@router.get("/form16")
def list_form16(current_user: User = Depends(_hr_required), db: Session = Depends(get_db)):
    from app.models.form16 import Form16
    from app.models.employee_profile import EmployeeProfile
    rows = db.query(Form16).order_by(Form16.uploaded_at.desc()).all()
    result = []
    for r in rows:
        profile = db.query(EmployeeProfile).filter(EmployeeProfile.user_id == r.user_id).first()
        emp_name = f"{r.user.first_name} {r.user.last_name}".strip() if r.user else str(r.user_id)
        result.append({
            "id": r.id, "user_id": r.user_id, "employee_name": emp_name,
            "fy_year": r.fy_year, "file_url": r.file_url,
            "original_filename": r.original_filename,
            "is_published": r.is_published,
            "uploaded_at": r.uploaded_at.isoformat() if r.uploaded_at else None,
        })
    return result


@router.post("/form16/upload")
async def upload_form16(
    user_id: int = Form(...),
    fy_year: str = Form(...),
    file: UploadFile = File(...),
    current_user: User = Depends(_hr_required),
    db: Session = Depends(get_db),
):
    import uuid as _uuid
    from app.models.form16 import Form16
    from app.core.storage import upload_file
    from app.core.permissions import detect_file_type

    data = await file.read()
    if len(data) > 20 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="File too large. Maximum size is 20 MB.")
    if detect_file_type(data) != "pdf":
        raise HTTPException(status_code=400, detail="Only PDF files are accepted for Form 16.")

    emp = db.query(User).filter(User.id == user_id).first()
    if not emp:
        raise HTTPException(status_code=404, detail="Employee not found")

    object_name = f"form16/{user_id}/{fy_year}/{_uuid.uuid4().hex[:8]}.pdf"
    url = upload_file(object_name, data, "application/pdf")

    record = Form16(
        user_id=user_id,
        fy_year=fy_year,
        file_url=url,
        original_filename=file.filename,
        is_published=False,
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    return {
        "id": record.id, "user_id": record.user_id, "fy_year": record.fy_year,
        "file_url": record.file_url, "original_filename": record.original_filename,
        "is_published": record.is_published,
    }


@router.patch("/form16/{record_id}/publish")
def toggle_form16_publish(record_id: int, current_user: User = Depends(_hr_required), db: Session = Depends(get_db)):
    from app.models.form16 import Form16
    record = db.query(Form16).filter(Form16.id == record_id).first()
    if not record:
        raise HTTPException(status_code=404, detail="Form 16 record not found")
    record.is_published = not record.is_published
    db.commit()
    return {"id": record.id, "is_published": record.is_published}


@router.delete("/form16/{record_id}")
def delete_form16(record_id: int, current_user: User = Depends(_hr_required), db: Session = Depends(get_db)):
    from app.models.form16 import Form16
    from app.core.storage import delete_file
    from app.core.config import settings
    record = db.query(Form16).filter(Form16.id == record_id).first()
    if not record:
        raise HTTPException(status_code=404, detail="Form 16 record not found")
    prefix = f"/minio/{settings.MINIO_BUCKET}/"
    if record.file_url.startswith(prefix):
        delete_file(record.file_url[len(prefix):])
    db.delete(record)
    db.commit()
    return {"message": "Deleted"}


# ── BIRTHDAY REMINDERS (HR VIEW) ──────────────────────────────────────────

@router.get("/birthday-reminders/today")
def get_today_birthday_reminders(
    current_user: User = Depends(_hr_required),
    db: Session = Depends(get_db),
):
    """Return all employees with birthday today along with acknowledgment status."""
    from datetime import datetime, timezone, timedelta
    from app.models.birthday_reminder import BirthdayReminder
    from app.models.employee_profile import EmployeeProfile

    _IST = timezone(timedelta(hours=5, minutes=30))
    today = datetime.now(_IST).date()

    profiles = db.query(EmployeeProfile).filter(
        EmployeeProfile.date_of_birth.isnot(None)
    ).all()

    result = []
    for profile in profiles:
        dob = profile.date_of_birth
        if not dob:
            continue
        if dob.month != today.month or dob.day != today.day:
            continue
        emp = db.query(User).filter(
            User.id == profile.user_id,
            User.is_active == True,  # noqa: E712
        ).first()
        if not emp:
            continue
        reminder = db.query(BirthdayReminder).filter(
            BirthdayReminder.employee_id == emp.id,
            BirthdayReminder.reminder_date == today,
        ).first()
        result.append({
            "employee_id": emp.id,
            "employee_name": f"{emp.first_name} {emp.last_name}",
            "photo_url": profile.photo_url if hasattr(profile, "photo_url") else None,
            "department": profile.department,
            "reminder_id": reminder.id if reminder else None,
            "acknowledged": reminder.acknowledged if reminder else False,
            "acknowledged_at": reminder.acknowledged_at.isoformat() if reminder and reminder.acknowledged_at else None,
        })
    return result


@router.post("/birthday-reminders/{reminder_id}/acknowledge")
def acknowledge_birthday_from_ui(
    reminder_id: int,
    current_user: User = Depends(_hr_required),
    db: Session = Depends(get_db),
):
    """HR acknowledges cake order from the dashboard UI (no token needed — uses auth)."""
    from datetime import datetime, timezone
    from app.models.birthday_reminder import BirthdayReminder

    reminder = db.query(BirthdayReminder).filter(BirthdayReminder.id == reminder_id).first()
    if not reminder:
        raise HTTPException(status_code=404, detail="Reminder not found")
    if not reminder.acknowledged:
        reminder.acknowledged = True
        reminder.acknowledged_at = datetime.now(timezone.utc)
        db.commit()
    return {"acknowledged": True}
