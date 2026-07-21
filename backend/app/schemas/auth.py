from pydantic import BaseModel, field_validator
from typing import Optional
import re


class RegisterRequest(BaseModel):
    email: str
    first_name: str
    last_name: str
    password: str
    role: str = "employee"
    access_token: Optional[str] = None
    otp_verification_token: str

    @field_validator('email')
    @classmethod
    def validate_email(cls, v: str) -> str:
        if not re.match(r'^[^\s@]+@[^\s@]+\.[^\s@]+$', v.strip()):
            raise ValueError('Enter a valid email address')
        return v.strip().lower()

    @field_validator('role')
    @classmethod
    def validate_role(cls, v: str) -> str:
        valid = {'employee', 'hr', 'intern', 'product_owner', 'project_manager', 'it_manager'}
        if v not in valid:
            raise ValueError(f'Invalid role. Must be one of: {", ".join(sorted(valid))}')
        return v


class LoginRequest(BaseModel):
    username: str
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"


class UserResponse(BaseModel):
    id: int
    employee_id: Optional[str] = None
    email: str
    username: str
    first_name: str
    last_name: str
    is_active: bool = True
    role: str = "employee"
    is_system: bool = False

    model_config = {"from_attributes": True}
