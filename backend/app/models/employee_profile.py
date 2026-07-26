from sqlalchemy import Column, Integer, String, Date, ForeignKey
from sqlalchemy.orm import relationship
from app.core.database import Base


class EmployeeProfile(Base):
    __tablename__ = "employee_profiles"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), unique=True, nullable=False)

    # Org hierarchy
    manager_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    manager = relationship("User", foreign_keys=[manager_id])

    # Org
    date_of_joining = Column(String, nullable=True)   # YYYY-MM-DD, set by HR only
    # 'bangalore' | 'kolkata' | NULL (unassigned) — set by HR only. Determines
    # which office's holiday calendar the employee sees.
    work_location = Column(String, nullable=True)

    # Bank
    bank_name = Column(String, nullable=True)
    account_number = Column(String, nullable=True)
    ifsc_code = Column(String, nullable=True)
    branch_name = Column(String, nullable=True)

    # Personal
    gender = Column(String, nullable=True)   # 'male' | 'female' | 'other'
    phone = Column(String, nullable=True)
    date_of_birth = Column(Date, nullable=True)
    department = Column(String, nullable=True)
    designation = Column(String, nullable=True)
    photo_url = Column(String, nullable=True)

    # Emergency contact
    emergency_contact_name = Column(String, nullable=True)
    emergency_contact_phone = Column(String, nullable=True)

    # Personal address
    personal_address_line1 = Column(String, nullable=True)
    personal_address_line2 = Column(String, nullable=True)
    personal_city = Column(String, nullable=True)
    personal_state = Column(String, nullable=True)
    personal_pincode = Column(String, nullable=True)
    personal_country = Column(String, nullable=True)

    # Permanent address
    permanent_address_line1 = Column(String, nullable=True)
    permanent_address_line2 = Column(String, nullable=True)
    permanent_city = Column(String, nullable=True)
    permanent_state = Column(String, nullable=True)
    permanent_pincode = Column(String, nullable=True)
    permanent_country = Column(String, nullable=True)

    user = relationship("User", back_populates="profile", foreign_keys=[user_id])
