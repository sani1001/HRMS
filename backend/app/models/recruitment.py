from sqlalchemy import Column, Integer, String, Text, Boolean, DateTime, ForeignKey
from sqlalchemy.sql import func
from sqlalchemy.orm import relationship
from app.core.database import Base


class JobOpening(Base):
    __tablename__ = "job_openings"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String, nullable=False)
    department = Column(String, nullable=True)
    location = Column(String, nullable=True)
    job_type = Column(String, default="full_time")  # full_time, part_time, contract, intern
    description = Column(Text, nullable=True)
    requirements = Column(Text, nullable=True)
    status = Column(String, default="open")  # open, on_hold, closed
    positions = Column(Integer, default=1)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    candidates = relationship("Candidate", back_populates="job_opening", cascade="all, delete-orphan")


class Candidate(Base):
    __tablename__ = "candidates"

    id = Column(Integer, primary_key=True, index=True)
    job_opening_id = Column(Integer, ForeignKey("job_openings.id"), nullable=True)
    name = Column(String, nullable=False)
    email = Column(String, nullable=True)
    phone = Column(String, nullable=True)
    position = Column(String, nullable=True)  # role applied for (free text)
    resume_url = Column(String, nullable=True)  # CV file URL
    status = Column(String, default="applied")  # applied, cv_screened, phone_screen, technical_interview, hr_interview, offer_released, joining, rejected
    source = Column(String, nullable=True)  # LinkedIn, Naukri, Referral, Walk-in, etc.
    offer_letter_released = Column(Boolean, nullable=False, default=False)
    expected_joining_date = Column(String, nullable=True)
    notes = Column(Text, nullable=True)
    applied_at = Column(DateTime(timezone=True), server_default=func.now())

    job_opening = relationship("JobOpening", back_populates="candidates")
