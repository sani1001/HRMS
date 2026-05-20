from pydantic import BaseModel
from datetime import date
from typing import Optional


class EmployeeOnLeave(BaseModel):
    id: int
    first_name: str
    last_name: str
    department: Optional[str] = None
    designation: Optional[str] = None
    photo_url: Optional[str] = None
    leave_type: str
    end_date: date

    model_config = {"from_attributes": True}


class EmployeeBirthday(BaseModel):
    id: int
    first_name: str
    last_name: str
    department: Optional[str] = None
    designation: Optional[str] = None
    photo_url: Optional[str] = None
    date_of_birth: date

    model_config = {"from_attributes": True}
