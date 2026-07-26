from sqlalchemy import Column, Integer, ForeignKey, String, DateTime
from sqlalchemy.sql import func
from sqlalchemy.orm import relationship
from app.core.database import Base


class Resignation(Base):
    __tablename__ = "resignations"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    # Who raised this on the employee's behalf — a Project Manager (for their
    # own team) or HR (for a Project Manager, who cannot self-raise).
    raised_by_id = Column(Integer, ForeignKey("users.id"), nullable=True, index=True)
    # pending_hr    — raised for a regular employee by their PM, awaiting HR review
    # pending_admin — raised for a PM by HR, or HR already cleared an employee's
    #                 request; awaiting final Admin approval
    # accepted      — Admin approved; notice period has started
    # rejected      — HR or Admin rejected
    status = Column(String, default="pending_hr", nullable=False)
    reason = Column(String, nullable=True)
    notice_days = Column(Integer, default=30, nullable=False)
    submitted_at = Column(DateTime(timezone=True), server_default=func.now())
    hr_approved_at = Column(DateTime(timezone=True), nullable=True)
    accepted_at = Column(DateTime(timezone=True), nullable=True)
    notice_end_date = Column(DateTime(timezone=True), nullable=True)
    withdrawn_at = Column(DateTime(timezone=True), nullable=True)

    user = relationship("User", foreign_keys=[user_id])
    raised_by = relationship("User", foreign_keys=[raised_by_id])
