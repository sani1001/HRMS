from pydantic import BaseModel, computed_field
from datetime import date, datetime
from typing import Optional


class AttendanceResponse(BaseModel):
    id: int
    user_id: int
    date: date
    hr_status: Optional[str] = None  # 'present' | 'absent' — set by HR
    notes: Optional[str] = None

    @computed_field
    @property
    def status(self) -> str:
        if self.hr_status in ('present', 'absent'):
            return self.hr_status
        return 'not_marked'

    model_config = {"from_attributes": True}


class PunchResponse(BaseModel):
    message: str
    time: datetime
    record: AttendanceResponse
