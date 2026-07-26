from sqlalchemy import Column, Integer, ForeignKey, Date, String, DateTime, UniqueConstraint
from sqlalchemy.sql import func
from sqlalchemy.orm import relationship
from app.core.database import Base


class CompOffRequest(Base):
    """A request to bank a Comp Off day, auto-created when an employee
    punches in on a Saturday or Sunday. HR approval credits comp_off_total
    on the employee's LeaveBalance for the year the request is approved in."""
    __tablename__ = "comp_off_requests"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    worked_date = Column(Date, nullable=False)
    status = Column(String, default="pending", nullable=False)  # pending | approved | rejected
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    reviewed_at = Column(DateTime(timezone=True), nullable=True)
    reviewed_by = Column(Integer, ForeignKey("users.id"), nullable=True)

    user = relationship("User", foreign_keys=[user_id])
    reviewer = relationship("User", foreign_keys=[reviewed_by])

    __table_args__ = (
        UniqueConstraint("user_id", "worked_date", name="uq_comp_off_request_user_date"),
    )
