from pydantic import BaseModel
from datetime import date
from typing import Optional


class ProfileUpdate(BaseModel):
    phone: Optional[str] = None
    date_of_birth: Optional[date] = None
    department: Optional[str] = None
    designation: Optional[str] = None
    photo_url: Optional[str] = None
    manager_id: Optional[int] = None

    personal_address_line1: Optional[str] = None
    personal_address_line2: Optional[str] = None
    personal_city: Optional[str] = None
    personal_state: Optional[str] = None
    personal_pincode: Optional[str] = None
    personal_country: Optional[str] = None

    permanent_address_line1: Optional[str] = None
    permanent_address_line2: Optional[str] = None
    permanent_city: Optional[str] = None
    permanent_state: Optional[str] = None
    permanent_pincode: Optional[str] = None
    permanent_country: Optional[str] = None

    bank_name: Optional[str] = None
    account_number: Optional[str] = None
    ifsc_code: Optional[str] = None
    account_holder_name: Optional[str] = None
    branch_name: Optional[str] = None
    upi_id: Optional[str] = None

class ProfileResponse(ProfileUpdate):
    id: int
    user_id: int

    model_config = {"from_attributes": True}
