from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.security import hash_password, verify_password, create_access_token
from app.models.user import User
from app.models.registration_token import RegistrationToken
from app.schemas.auth import RegisterRequest, LoginRequest, TokenResponse, UserResponse
from app.api.dependencies.auth import get_current_user

router = APIRouter()

ROLES_REQUIRING_TOKEN = {"hr", "product_owner", "project_manager"}


@router.post("/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    if db.query(User).filter(User.email == payload.email).first():
        raise HTTPException(status_code=400, detail="Email already registered")

    if payload.role in ROLES_REQUIRING_TOKEN:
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
        reg_token.is_used = True

    username = payload.email.split("@")[0]
    base = username
    count = 1
    while db.query(User).filter(User.username == username).first():
        username = f"{base}{count}"
        count += 1

    user = User(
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
    return user


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    user = (
        db.query(User).filter(User.username == payload.username).first()
        or db.query(User).filter(User.email == payload.username).first()
    )
    if not user or not verify_password(payload.password, user.hashed_password):
        raise HTTPException(status_code=401, detail="Invalid username or password")
    if not user.is_active:
        raise HTTPException(status_code=403, detail="Account is disabled")

    token = create_access_token(subject=str(user.id))
    return {"access_token": token, "token_type": "bearer"}


@router.get("/me", response_model=UserResponse)
def me(current_user: User = Depends(get_current_user)):
    return current_user
