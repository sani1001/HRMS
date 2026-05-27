from sqlalchemy import Column, Integer, String, Date, DateTime, ForeignKey, Text, Boolean
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from app.core.database import Base


class EmployeeAssignment(Base):
    __tablename__ = "pm_assignments"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    project_id = Column(Integer, ForeignKey("pm_projects.id"), nullable=False, index=True)
    role = Column(String, nullable=False, default="developer")
    assigned_from = Column(Date, nullable=False)
    assigned_until = Column(Date, nullable=True)
    is_active = Column(Boolean, nullable=False, default=True)
    notes = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    user = relationship("User")
    project = relationship("Project", back_populates="assignments")


class TransferHistory(Base):
    __tablename__ = "pm_transfer_history"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    from_project_id = Column(Integer, ForeignKey("pm_projects.id"), nullable=True)
    to_project_id = Column(Integer, ForeignKey("pm_projects.id"), nullable=True)
    transfer_date = Column(Date, nullable=False)
    reason = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    user = relationship("User")
    from_project = relationship("Project", foreign_keys=[from_project_id])
    to_project = relationship("Project", foreign_keys=[to_project_id])
