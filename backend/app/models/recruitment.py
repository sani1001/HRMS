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
    # Pipeline stage: cv, telephonic, technical, hr, selected, rejected
    status = Column(String, default="cv")
    source = Column(String, nullable=True)  # LinkedIn, Naukri, Referral, Walk-in, etc.
    # Technical-interview interviewer + scheduled date, assigned at the telephonic stage
    interviewer_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    interview_date = Column(String, nullable=True)  # YYYY-MM-DD
    offer_letter_released = Column(Boolean, nullable=False, default=False)
    offer_letter_url = Column(String, nullable=True)
    offer_ctc = Column(String, nullable=True)
    offer_manager = Column(String, nullable=True)
    expected_joining_date = Column(String, nullable=True)
    rejection_rating = Column(Integer, nullable=True)  # 1-10, set on rejection
    notes = Column(Text, nullable=True)
    applied_at = Column(DateTime(timezone=True), server_default=func.now())

    job_opening = relationship("JobOpening", back_populates="candidates")
    interviewer = relationship("User", foreign_keys=[interviewer_id])
    history = relationship("CandidateHistory", back_populates="candidate", cascade="all, delete-orphan", order_by="CandidateHistory.created_at")


class CandidateHistory(Base):
    __tablename__ = "candidate_history"

    id = Column(Integer, primary_key=True, index=True)
    candidate_id = Column(Integer, ForeignKey("candidates.id", ondelete="CASCADE"), nullable=False, index=True)
    text = Column(String, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    candidate = relationship("Candidate", back_populates="history")
