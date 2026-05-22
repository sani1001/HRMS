from pydantic import BaseModel, computed_field
from datetime import date, datetime
from typing import Optional

WORK_HOURS_REQUIRED = 8.0
LUNCH_BREAK_HOURS = 1.0
LUNCH_DEDUCTION_THRESHOLD_HOURS = 5.0


class PunchInRequest(BaseModel):
    ip_address: Optional[str] = None
    location: Optional[str] = None


class AttendanceResponse(BaseModel):
    id: int
    user_id: int
    date: date
    punch_in: Optional[datetime] = None
    punch_out: Optional[datetime] = None
    ip_address: Optional[str] = None
    location: Optional[str] = None
    notes: Optional[str] = None

    @computed_field
    @property
    def total_minutes(self) -> Optional[int]:
        if self.punch_in and self.punch_out:
            raw = (self.punch_out - self.punch_in).total_seconds() / 60
            # deduct 1hr lunch if worked more than 5hrs
            if raw / 60 > LUNCH_DEDUCTION_THRESHOLD_HOURS:
                raw -= LUNCH_BREAK_HOURS * 60
            return max(0, int(raw))
        return None

    @computed_field
    @property
    def effective_hours(self) -> Optional[float]:
        if self.total_minutes is not None:
            return round(self.total_minutes / 60, 2)
        return None

    @computed_field
    @property
    def is_absent(self) -> bool:
        if self.punch_in is None:
            return True
        if self.effective_hours is not None and self.effective_hours < WORK_HOURS_REQUIRED:
            return True
        return False

    @computed_field
    @property
    def status(self) -> str:
        if self.punch_in is None:
            return "absent"
        if self.punch_out is None:
            return "in_progress"
        if self.effective_hours is not None and self.effective_hours < WORK_HOURS_REQUIRED:
            return "partial"
        return "present"

    model_config = {"from_attributes": True}


class PunchResponse(BaseModel):
    message: str
    time: datetime
    record: AttendanceResponse
