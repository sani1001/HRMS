from pydantic import BaseModel, computed_field
from datetime import date, datetime, timezone, timedelta
from typing import Optional

_IST = timezone(timedelta(hours=5, minutes=30))


def _ist_today() -> date:
    return datetime.now(_IST).date()


class PunchInRequest(BaseModel):
    ip_address: Optional[str] = None
    location: Optional[str] = None
    work_mode: str = 'wfh'  # 'wfh' | 'wfo'


class AttendanceResponse(BaseModel):
    id: int
    user_id: int
    date: date
    punch_in: Optional[datetime] = None
    punch_out: Optional[datetime] = None
    ip_address: Optional[str] = None
    location: Optional[str] = None
    notes: Optional[str] = None
    hr_status: Optional[str] = None
    work_mode: Optional[str] = None

    @computed_field
    @property
    def effective_hours(self) -> Optional[float]:
        if self.punch_in and self.punch_out:
            diff = (self.punch_out - self.punch_in).total_seconds()
            hours = diff / 3600
            # HR-marked days use the recorded shift as-is — there's no
            # observed break to subtract from a nominal 9h day.
            if hours >= 5 and self.hr_status != 'present':
                hours -= 0.5  # deduct 30-min lunch
            return round(hours, 2)
        # HR marked present without any real punch on record (legacy or override)
        if self.hr_status == 'present' and not self.punch_in:
            return 9.0
        # Forgotten punch-out (no punch-out at all, past day) — there's no
        # real end time to measure and the day now counts as absent (see
        # status below), so there's no meaningful hours figure to show.
        return None

    @computed_field
    @property
    def total_minutes(self) -> Optional[int]:
        if self.punch_in and self.punch_out:
            return int((self.punch_out - self.punch_in).total_seconds() / 60)
        if self.punch_in and not self.punch_out:
            if self.date < _ist_today():
                # Forgotten punch-out on a past day — no real end time to
                # measure, and the day now counts as absent (see status
                # below), so there's no meaningful minutes figure to show.
                return None
            # Still punched in today — elapsed so far, so an in-progress day
            # shows a live-ish value instead of blank.
            now = datetime.now(timezone.utc)
            return max(0, int((now - self.punch_in).total_seconds() / 60))
        if self.hr_status == 'present' and not self.punch_in:
            return 540
        return None

    @computed_field
    @property
    def status(self) -> str:
        # A live, still-open punch today reflects real activity happening
        # right now — it reads as "in progress" even if HR left a stale
        # present/absent mark on the record earlier in the day.
        if self.punch_in and not self.punch_out and self.date >= _ist_today():
            return 'in_progress'
        # HR override takes priority
        if self.hr_status in ('present', 'absent'):
            return self.hr_status
        if self.punch_in:
            if not self.punch_out:
                # A past day left open (forgotten punch-out) — there's no
                # way to confirm a full day was worked, so it counts absent.
                return 'absent'
            hours = self.effective_hours or 0
            if hours >= 9:
                return 'present'
            if hours >= 4.5:
                return 'partial'
            return 'absent'
        return 'not_marked'

    model_config = {"from_attributes": True}


class PunchResponse(BaseModel):
    message: str
    time: datetime
    record: AttendanceResponse
