from sqlalchemy import Column, Integer, ForeignKey, Date, String, Enum
from sqlalchemy.orm import relationship
from app.core.database import Base
import enum


class LeaveStatus(str, enum.Enum):
    pending = "pending"
    approved = "approved"
    rejected = "rejected"


class LeaveType(str, enum.Enum):
    casual = "casual"
    sick = "sick"
    earned = "earned"
    maternity = "maternity"
    paternity = "paternity"
    other = "other"


class Leave(Base):
    __tablename__ = "leaves"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    leave_type = Column(String, default="casual", nullable=False)
    start_date = Column(Date, nullable=False)
    end_date = Column(Date, nullable=False)
    working_days = Column(Integer, nullable=True)
    reason = Column(String, nullable=True)
    destination = Column(String, nullable=True)
    document_url = Column(String, nullable=True)
    status = Column(String, default="pending", nullable=False)

    user = relationship("User", back_populates="leaves")
