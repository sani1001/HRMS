from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime


class SalarySlipCreate(BaseModel):
    user_id: int
    month: int
    year: int
    employee_code: Optional[str] = None
    pan: Optional[str] = None
    aadhar: Optional[str] = None
    uan: Optional[str] = None
    date_of_joining: Optional[str] = None
    basic: float = 0.0
    hra: float = 0.0
    food_allowance: float = 0.0
    lta: float = 0.0
    conveyance: float = 0.0
    special_allowance: float = 0.0
    provident_fund: float = 0.0
    professional_tax: float = 0.0
    income_tax: float = 0.0
    advance_loan: float = 0.0
    other_deduction: float = 0.0
    is_published: bool = True


class SalarySlipMeta(BaseModel):
    id: int
    month: int
    year: int
    model_config = {"from_attributes": True}


class SalarySlipResponse(BaseModel):
    id: int
    user_id: int
    month: int
    year: int
    employee_code: Optional[str] = None
    pan: Optional[str] = None
    aadhar: Optional[str] = None
    uan: Optional[str] = None
    date_of_joining: Optional[str] = None
    basic: float
    hra: float
    food_allowance: float
    lta: float
    conveyance: float
    special_allowance: float
    provident_fund: float
    professional_tax: float
    income_tax: float
    advance_loan: float
    other_deduction: float
    is_published: bool
    created_at: datetime
    pdf_url: Optional[str] = None
    employee_name: Optional[str] = None
    designation: Optional[str] = None
    bank_name: Optional[str] = None
    account_number: Optional[str] = None
    ifsc_code: Optional[str] = None
    branch_name: Optional[str] = None
    model_config = {"from_attributes": True}
