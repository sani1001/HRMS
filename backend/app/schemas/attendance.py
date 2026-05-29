from pydantic import BaseModel, computed_field
from datetime import date, datetime, timezone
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
    total_worked_seconds: int = 0
    ip_address: Optional[str] = None
    location: Optional[str] = None
    notes: Optional[str] = None

    @computed_field
    @property
    def total_minutes(self) -> Optional[int]:
        # total_worked_seconds accumulates all CLOSED sessions for this day.
        # punch_in/punch_out represent only the current (or last) session.
        # When a session closes, its duration is added to total_worked_seconds
        # and punch_out is set. We must NOT add punch_in-punch_out again
        # because it is already included in total_worked_seconds.
        total_sec = self.total_worked_seconds or 0
        if total_sec == 0 and self.punch_in is not None and self.punch_out is not None:
            punch_in = self.punch_in
            punch_out = self.punch_out
            if punch_in.tzinfo is None:
                punch_in = punch_in.replace(tzinfo=timezone.utc)
            if punch_out.tzinfo is None:
                punch_out = punch_out.replace(tzinfo=timezone.utc)
            total_sec = max(0, int((punch_out - punch_in).total_seconds()))
        if total_sec == 0 and self.punch_in is None:
            return None
        raw_minutes = total_sec / 60
        if raw_minutes / 60 > LUNCH_DEDUCTION_THRESHOLD_HOURS:
            raw_minutes -= LUNCH_BREAK_HOURS * 60
        return max(0, int(raw_minutes))

    @computed_field
    @property
    def effective_hours(self) -> Optional[float]:
        if self.total_minutes is not None:
            return round(self.total_minutes / 60, 2)
        return None

    @computed_field
    @property
    def is_absent(self) -> bool:
        total_sec = self.total_worked_seconds or 0
        if self.punch_in is None and total_sec == 0:
            return True
        if self.effective_hours is not None and self.effective_hours < WORK_HOURS_REQUIRED:
            return True
        return False

    @computed_field
    @property
    def status(self) -> str:
        total_sec = self.total_worked_seconds or 0
        if self.punch_in is None and total_sec == 0:
            return "absent"
        if self.punch_in is not None and self.punch_out is None:
            return "in_progress"
        if self.effective_hours is not None and self.effective_hours >= WORK_HOURS_REQUIRED:
            return "present"
        return "partial"

    model_config = {"from_attributes": True}


class PunchResponse(BaseModel):
    message: str
    time: datetime
    record: AttendanceResponse
