from pydantic import BaseModel
from datetime import date
from typing import Optional


class ProfileUpdate(BaseModel):
    first_name: Optional[str] = None
    last_name: Optional[str] = None
    gender: Optional[str] = None
    phone: Optional[str] = None
    date_of_birth: Optional[date] = None
    department: Optional[str] = None
    designation: Optional[str] = None
    photo_url: Optional[str] = None
    manager_id: Optional[int] = None
    date_of_joining: Optional[str] = None
    work_location: Optional[str] = None
    emergency_contact_name: Optional[str] = None
    emergency_contact_phone: Optional[str] = None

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

class ProfileResponse(ProfileUpdate):
    id: int
    user_id: int

    model_config = {"from_attributes": True}
