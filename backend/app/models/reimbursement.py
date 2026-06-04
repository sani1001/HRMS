from sqlalchemy import Column, Integer, String, Float, Date, DateTime, ForeignKey
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from app.core.database import Base


class Reimbursement(Base):
    __tablename__ = "reimbursements"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    claim_type = Column(String, nullable=False)   # Travel | Meal | Medical | Internet | Other
    amount = Column(Float, nullable=False)
    claim_date = Column(Date, nullable=False)
    description = Column(String, nullable=True)
    bill_url = Column(String, nullable=True)
    status = Column(String, nullable=False, default="submitted")
    # submitted → approved → paid  (HR approves directly)
    submitted_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
    paid_at = Column(DateTime(timezone=True), nullable=True)

    user = relationship("User")
