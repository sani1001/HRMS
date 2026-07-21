import random
import io
from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form
from sqlalchemy.orm import Session
from pydantic import BaseModel
from app.core.database import get_db
from app.core.security import hash_password
from app.core.email import send_email, otp_email_html
from app.models.user import User
from app.models.employee_profile import EmployeeProfile
from app.models.email_otp import EmailOTP
from app.api.dependencies.auth import get_current_user

router = APIRouter()

BULK_OTP_PURPOSE = "bulk_upload"

REQUIRED_COLS = [
    "first_name", "last_name", "email", "password", "phone",
    "department", "designation", "date_of_joining",
]
OPTIONAL_COLS = [
    "date_of_birth", "emergency_contact_name", "emergency_contact_phone",
    "personal_address_line1", "personal_address_line2",
    "personal_city", "personal_state", "personal_pincode", "personal_country",
]
ALL_COLS = REQUIRED_COLS + OPTIONAL_COLS


def _require_admin(current_user: User = Depends(get_current_user)) -> User:
    if current_user.role != "product_owner" or current_user.is_system:
        raise HTTPException(status_code=403, detail="Only Admin can perform bulk employee upload")
    return current_user


class SendBulkOTPRequest(BaseModel):
    pass


@router.post("/send-otp")
def send_bulk_otp(
    db: Session = Depends(get_db),
    current_user: User = Depends(_require_admin),
):
    email = current_user.email
    db.query(EmailOTP).filter(
        EmailOTP.email == email,
        EmailOTP.is_verified == False,  # noqa: E712
    ).delete()
    db.commit()

    otp = str(random.randint(100000, 999999))
    expires_at = datetime.now(timezone.utc) + timedelta(minutes=10)
    record = EmailOTP(email=email, otp=otp, expires_at=expires_at)
    db.add(record)
    db.commit()

    sent = send_email(
        email,
        "Bulk Employee Upload OTP — Artelus HRM",
        otp_email_html(otp),
        background=False,
    )
    if not sent:
        raise HTTPException(status_code=503, detail="Failed to send OTP email. Please check SMTP configuration.")
    return {"message": f"OTP sent to {email}"}


@router.post("/employees")
def bulk_upload_employees(
    otp: str = Form(...),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(_require_admin),
):
    # Verify OTP
    email = current_user.email
    record = (
        db.query(EmailOTP)
        .filter(
            EmailOTP.email == email,
            EmailOTP.otp == otp.strip(),
            EmailOTP.is_verified == False,  # noqa: E712
        )
        .first()
    )
    if not record:
        raise HTTPException(status_code=400, detail="Invalid OTP. Please check the code and try again.")
    if record.expires_at.replace(tzinfo=timezone.utc) < datetime.now(timezone.utc):
        raise HTTPException(status_code=400, detail="OTP has expired. Please request a new one.")

    # Consume OTP
    db.delete(record)
    db.commit()

    # Parse Excel
    try:
        import openpyxl
        contents = file.file.read()
        wb = openpyxl.load_workbook(io.BytesIO(contents), data_only=True)
        ws = wb.active
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid Excel file. Please upload a valid .xlsx file.")

    headers = [str(cell.value).strip().lower() if cell.value else "" for cell in ws[1]]
    missing = [c for c in REQUIRED_COLS if c not in headers]
    if missing:
        raise HTTPException(status_code=400, detail=f"Missing required columns: {', '.join(missing)}")

    col_index = {col: headers.index(col) for col in ALL_COLS if col in headers}

    results = []
    for row_num, row in enumerate(ws.iter_rows(min_row=2, values_only=True), start=2):
        if not any(row):
            continue

        def get(col: str):
            idx = col_index.get(col)
            if idx is None:
                return None
            val = row[idx]
            if val is None:
                return None
            return str(val).strip() or None

        row_email = get("email")
        first_name = get("first_name")
        last_name = get("last_name")
        password = get("password")
        phone = get("phone")
        department = get("department")
        designation = get("designation")
        date_of_joining = get("date_of_joining")

        # Validate required fields
        missing_fields = [f for f, v in {
            "first_name": first_name, "last_name": last_name,
            "email": row_email, "password": password, "phone": phone,
            "department": department, "designation": designation,
            "date_of_joining": date_of_joining,
        }.items() if not v]

        if missing_fields:
            results.append({"row": row_num, "email": row_email or "—", "status": "error",
                            "message": f"Missing required fields: {', '.join(missing_fields)}"})
            continue

        if db.query(User).filter(User.email == row_email.lower()).first():
            results.append({"row": row_num, "email": row_email, "status": "skipped",
                            "message": "Email already registered"})
            continue

        try:
            username_base = row_email.split("@")[0]
            username = username_base
            suffix = 1
            while db.query(User).filter(User.username == username).first():
                username = f"{username_base}{suffix}"
                suffix += 1

            from app.services.hr_service import generate_employee_id

            new_user = User(
                employee_id=generate_employee_id(db),
                email=row_email.lower(),
                username=username,
                first_name=first_name,
                last_name=last_name,
                hashed_password=hash_password(password),
                role="employee",
                is_active=True,
            )
            db.add(new_user)
            db.flush()

            dob_raw = get("date_of_birth")
            dob = None
            if dob_raw:
                for fmt in ("%Y-%m-%d", "%d/%m/%Y", "%d-%m-%Y", "%m/%d/%Y"):
                    try:
                        dob = datetime.strptime(dob_raw, fmt).date()
                        break
                    except ValueError:
                        pass

            # Normalise date_of_joining to YYYY-MM-DD string
            doj = date_of_joining
            for fmt in ("%d/%m/%Y", "%d-%m-%Y", "%m/%d/%Y"):
                try:
                    doj = datetime.strptime(date_of_joining, fmt).strftime("%Y-%m-%d")
                    break
                except ValueError:
                    pass

            profile = EmployeeProfile(
                user_id=new_user.id,
                phone=phone,
                department=department,
                designation=designation,
                date_of_joining=doj,
                date_of_birth=dob,
                emergency_contact_name=get("emergency_contact_name"),
                emergency_contact_phone=get("emergency_contact_phone"),
                personal_address_line1=get("personal_address_line1"),
                personal_address_line2=get("personal_address_line2"),
                personal_city=get("personal_city"),
                personal_state=get("personal_state"),
                personal_pincode=get("personal_pincode"),
                personal_country=get("personal_country"),
            )
            db.add(profile)
            db.commit()
            results.append({"row": row_num, "email": row_email, "status": "created",
                            "message": f"{first_name} {last_name} created successfully"})
        except Exception as e:
            db.rollback()
            results.append({"row": row_num, "email": row_email or "—", "status": "error",
                            "message": f"Unexpected error: {str(e)}"})

    created = sum(1 for r in results if r["status"] == "created")
    skipped = sum(1 for r in results if r["status"] == "skipped")
    errors = sum(1 for r in results if r["status"] == "error")

    return {
        "summary": {"created": created, "skipped": skipped, "errors": errors, "total": len(results)},
        "results": results,
    }
