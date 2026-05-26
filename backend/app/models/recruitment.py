from sqlalchemy import Column, Integer, String, Text, DateTime, ForeignKey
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
    resume_url = Column(String, nullable=True)
    status = Column(String, default="applied")  # applied, shortlisted, interviewing, offered, rejected, hired
    source = Column(String, nullable=True)  # LinkedIn, Naukri, Referral, Walk-in, etc.
    notes = Column(Text, nullable=True)
    applied_at = Column(DateTime(timezone=True), server_default=func.now())

    job_opening = relationship("JobOpening", back_populates="candidates")
