from pydantic import BaseModel
from typing import Optional
from datetime import date, datetime


class ReimbursementCreate(BaseModel):
    claim_type: str
    amount: float
    claim_date: date
    description: Optional[str] = None
    bill_url: Optional[str] = None


class ReimbursementStatusUpdate(BaseModel):
    status: str  # approved | paid | rejected


class ReimbursementResponse(BaseModel):
    id: int
    user_id: int
    claim_type: str
    amount: float
    claim_date: date
    description: Optional[str] = None
    bill_url: Optional[str] = None
    status: str
    submitted_at: datetime
    updated_at: Optional[datetime] = None
    paid_at: Optional[datetime] = None
    model_config = {"from_attributes": True}
