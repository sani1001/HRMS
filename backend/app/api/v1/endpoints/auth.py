import secrets
import random
from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, HTTPException, Request, status
from slowapi import Limiter
from slowapi.util import get_remote_address
from sqlalchemy.orm import Session

limiter = Limiter(key_func=get_remote_address)
from pydantic import BaseModel, EmailStr
from app.core.database import get_db
from app.core.security import hash_password, verify_password, create_access_token
from app.core.config import settings
from app.core.email import send_email, welcome_email_html, reset_password_email_html, otp_email_html
from app.models.user import User
from app.models.registration_token import RegistrationToken
from app.models.password_reset_token import PasswordResetToken
from app.models.email_otp import EmailOTP
from app.schemas.auth import RegisterRequest, LoginRequest, TokenResponse, UserResponse
from app.api.dependencies.auth import get_current_user

router = APIRouter()


class SendOTPRequest(BaseModel):
    email: str


class VerifyOTPRequest(BaseModel):
    email: str
    otp: str


@router.post("/send-otp")
@limiter.limit("30/minute")
def send_registration_otp(request: Request, payload: SendOTPRequest, db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    if not email or '@' not in email:
        raise HTTPException(status_code=400, detail="Enter a valid email address")
    if db.query(User).filter(User.email == email).first():
        raise HTTPException(status_code=400, detail="This email is already registered")
    has_token = (
        db.query(RegistrationToken)
        .filter(RegistrationToken.email == email, RegistrationToken.is_used == False)  # noqa: E712
        .first()
    )
    if not has_token:
        raise HTTPException(
            status_code=403,
            detail="This email address has not been issued an access token. Contact your administrator.",
        )
    # Delete old unverified OTPs for this email
    db.query(EmailOTP).filter(EmailOTP.email == email, EmailOTP.is_verified == False).delete()  # noqa: E712
    db.commit()
    otp = str(random.randint(100000, 999999))
    expires_at = datetime.now(timezone.utc) + timedelta(minutes=10)
    record = EmailOTP(email=email, otp=otp, expires_at=expires_at)
    db.add(record)
    db.commit()
    sent = send_email(email, "Your Registration OTP — Artelus HRM", otp_email_html(otp), background=False)
    if not sent:
        raise HTTPException(status_code=503, detail="Failed to send OTP email. Please check SMTP configuration.")
    return {"message": "OTP sent to your email address"}


@router.post("/verify-otp")
@limiter.limit("60/minute")
def verify_registration_otp(request: Request, payload: VerifyOTPRequest, db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    record = (
        db.query(EmailOTP)
        .filter(EmailOTP.email == email, EmailOTP.otp == payload.otp.strip(), EmailOTP.is_verified == False)  # noqa: E712
        .first()
    )
    if not record:
        raise HTTPException(status_code=400, detail="Invalid OTP. Please check the code and try again.")
    if record.expires_at.replace(tzinfo=timezone.utc) < datetime.now(timezone.utc):
        raise HTTPException(status_code=400, detail="OTP has expired. Please request a new one.")
    verification_token = secrets.token_urlsafe(32)
    record.is_verified = True
    record.verification_token = verification_token
    # Extend expiry so they have 1 hour to complete registration
    record.expires_at = datetime.now(timezone.utc) + timedelta(hours=1)
    db.commit()
    return {"verification_token": verification_token}


@router.post("/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    if db.query(User).filter(User.email == payload.email).first():
        raise HTTPException(status_code=400, detail="Email already registered")

    # Validate email OTP verification token
    otp_record = (
        db.query(EmailOTP)
        .filter(
            EmailOTP.email == payload.email,
            EmailOTP.verification_token == payload.otp_verification_token,
            EmailOTP.is_verified == True,  # noqa: E712
        )
        .first()
    )
    if not otp_record:
        raise HTTPException(status_code=400, detail="Email not verified. Please verify your email with OTP before registering.")
    if otp_record.expires_at.replace(tzinfo=timezone.utc) < datetime.now(timezone.utc):
        raise HTTPException(status_code=400, detail="Email verification expired. Please verify your email again.")

    if not payload.access_token:
        label = payload.role.replace("_", " ").title()
        raise HTTPException(
            status_code=400,
            detail=f"An access token is required to register as {label}. Contact your administrator."
        )
    reg_token = (
        db.query(RegistrationToken)
        .filter(
            RegistrationToken.token == payload.access_token,
            RegistrationToken.role == payload.role,
            RegistrationToken.is_used == False,  # noqa: E712
        )
        .first()
    )
    if not reg_token:
        raise HTTPException(status_code=400, detail="Invalid or already used access token")
    if reg_token.email.strip().lower() != payload.email.strip().lower():
        raise HTTPException(status_code=400, detail="This access token was not issued for this email address")
    reg_token.is_used = True

    username = payload.email.split("@")[0]
    base = username
    count = 1
    while db.query(User).filter(User.username == username).first():
        username = f"{base}{count}"
        count += 1

    from app.services.hr_service import generate_employee_id

    user = User(
        employee_id=generate_employee_id(db),
        email=payload.email,
        username=username,
        first_name=payload.first_name,
        last_name=payload.last_name,
        hashed_password=hash_password(payload.password),
        role=payload.role,
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    send_email(
        user.email,
        "Welcome to Artelus HRM Portal",
        welcome_email_html(user.first_name, user.email),
    )

    return user


@router.post("/login", response_model=TokenResponse)
@limiter.limit("100/minute")
def login(request: Request, payload: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == payload.username).first()
    if not user or not verify_password(payload.password, user.hashed_password):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    if not user.is_active:
        raise HTTPException(status_code=403, detail="Account is disabled")

    token = create_access_token(subject=str(user.id))
    return {"access_token": token, "token_type": "bearer"}


@router.get("/me", response_model=UserResponse)
def me(current_user: User = Depends(get_current_user)):
    return current_user


# ── Forgot / Reset password ────────────────────────────────────────────

class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    token: str
    new_password: str


@router.post("/forgot-password", status_code=200)
@limiter.limit("20/minute")
def forgot_password(request: Request, payload: ForgotPasswordRequest, db: Session = Depends(get_db)):
    # Always return 200 to prevent email enumeration
    user = db.query(User).filter(User.email == payload.email).first()
    if not user:
        return {"message": "If that email is registered, a reset link has been sent."}

    if user.is_system:
        raise HTTPException(status_code=400, detail="Password cannot be changed for this account.")

    # Invalidate any existing unused tokens for this user
    db.query(PasswordResetToken).filter(
        PasswordResetToken.user_id == user.id,
        PasswordResetToken.is_used == False,  # noqa: E712
    ).update({"is_used": True})
    db.commit()

    token = secrets.token_urlsafe(32)
    reset_token = PasswordResetToken(
        user_id=user.id,
        token=token,
        expires_at=datetime.now(timezone.utc) + timedelta(hours=1),
    )
    db.add(reset_token)
    db.commit()

    reset_link = f"{settings.FRONTEND_URL}/reset-password?token={token}"
    send_email(
        user.email,
        "Reset your Artelus HRM password",
        reset_password_email_html(user.first_name, reset_link),
    )

    return {"message": "If that email is registered, a reset link has been sent."}


@router.post("/reset-password", status_code=200)
@limiter.limit("20/minute")
def reset_password(request: Request, payload: ResetPasswordRequest, db: Session = Depends(get_db)):
    if len(payload.new_password) < 8:
        raise HTTPException(status_code=400, detail="Password must be at least 8 characters")

    reset_token = (
        db.query(PasswordResetToken)
        .filter(
            PasswordResetToken.token == payload.token,
            PasswordResetToken.is_used == False,  # noqa: E712
        )
        .first()
    )
    if not reset_token:
        raise HTTPException(status_code=400, detail="Invalid or already used reset link")

    if reset_token.expires_at.replace(tzinfo=timezone.utc) < datetime.now(timezone.utc):
        raise HTTPException(status_code=400, detail="Reset link has expired. Please request a new one.")

    user = db.query(User).filter(User.id == reset_token.user_id).first()
    if not user:
        raise HTTPException(status_code=400, detail="User not found")

    if user.is_system:
        raise HTTPException(status_code=400, detail="Password cannot be changed for this account.")

    user.hashed_password = hash_password(payload.new_password)
    reset_token.is_used = True
    db.commit()

    return {"message": "Password reset successfully. You can now sign in."}
