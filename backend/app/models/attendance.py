from sqlalchemy import Column, Integer, ForeignKey, Date, DateTime, String
from sqlalchemy.orm import relationship
from app.core.database import Base


class Attendance(Base):
    __tablename__ = "attendance"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    date = Column(Date, nullable=False)
    punch_in = Column(DateTime(timezone=True), nullable=True)
    punch_out = Column(DateTime(timezone=True), nullable=True)
    # Accumulated seconds from all closed sessions for this day
    total_worked_seconds = Column(Integer, default=0, nullable=False)
    notes = Column(String, nullable=True)
    ip_address = Column(String, nullable=True)
    location = Column(String, nullable=True)
    hr_status = Column(String, nullable=True)  # 'present' | 'absent' — set by HR
    work_mode = Column(String, nullable=True)  # 'wfh' | 'wfo' — set at punch-in

    user = relationship("User", back_populates="attendance_records")
