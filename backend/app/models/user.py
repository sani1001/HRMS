from sqlalchemy import Column, Integer, String, Boolean, DateTime
from sqlalchemy.sql import func
from sqlalchemy.orm import relationship
from app.core.database import Base


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    employee_id = Column(String, unique=True, index=True, nullable=True)
    email = Column(String, unique=True, index=True, nullable=False)
    username = Column(String, unique=True, index=True, nullable=False)
    first_name = Column(String, nullable=False)
    last_name = Column(String, nullable=False)
    hashed_password = Column(String, nullable=False)
    role = Column(String, default="employee", server_default="employee", nullable=False)
    is_active = Column(Boolean, default=True)
    is_system = Column(Boolean, default=False, server_default="false")
    account_status = Column(String, default="active", server_default="active", nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    profile = relationship("EmployeeProfile", back_populates="user", uselist=False, cascade="all, delete-orphan", foreign_keys="[EmployeeProfile.user_id]")
    attendance_records = relationship("Attendance", back_populates="user", cascade="all, delete-orphan")
    leaves = relationship("Leave", back_populates="user", cascade="all, delete-orphan")
    wall_posts_authored = relationship("WallPost", foreign_keys="WallPost.author_id", back_populates="author", cascade="all, delete-orphan")
    wall_posts_received = relationship("WallPost", foreign_keys="WallPost.target_employee_id", back_populates="target_employee")
    leave_balances = relationship("LeaveBalance", back_populates="user", cascade="all, delete-orphan")
    employee_documents = relationship("EmployeeDocument", back_populates="user", cascade="all, delete-orphan")
    form16_docs = relationship("Form16", back_populates="user", cascade="all, delete-orphan")
    notifications = relationship("Notification", back_populates="user", cascade="all, delete-orphan")
