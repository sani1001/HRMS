from pydantic import BaseModel
from datetime import datetime
from typing import Optional


class ResignationSubmit(BaseModel):
    reason: Optional[str] = None
    notice_days: int = 30


class ResignationResponse(BaseModel):
    id: int
    user_id: int
    status: str
    reason: Optional[str] = None
    notice_days: int
    submitted_at: Optional[datetime] = None
    accepted_at: Optional[datetime] = None
    notice_end_date: Optional[datetime] = None
    withdrawn_at: Optional[datetime] = None

    model_config = {"from_attributes": True}


class ResignationAdminView(ResignationResponse):
    employee_name: str
    employee_email: str
