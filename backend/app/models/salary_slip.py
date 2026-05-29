from sqlalchemy import Column, Integer, String, Float, Boolean, DateTime, ForeignKey
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from app.core.database import Base


class SalarySlip(Base):
    __tablename__ = "salary_slips"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    month = Column(Integer, nullable=False)   # 1–12
    year = Column(Integer, nullable=False)

    employee_code = Column(String, nullable=True)
    pan = Column(String, nullable=True)
    aadhar = Column(String, nullable=True)
    uan = Column(String, nullable=True)
    date_of_joining = Column(String, nullable=True)

    # Earnings
    basic = Column(Float, nullable=False, default=0.0)
    hra = Column(Float, nullable=False, default=0.0)
    food_allowance = Column(Float, nullable=False, default=0.0)
    lta = Column(Float, nullable=False, default=0.0)
    conveyance = Column(Float, nullable=False, default=0.0)
    special_allowance = Column(Float, nullable=False, default=0.0)

    # Deductions
    provident_fund = Column(Float, nullable=False, default=0.0)
    professional_tax = Column(Float, nullable=False, default=0.0)
    income_tax = Column(Float, nullable=False, default=0.0)
    advance_loan = Column(Float, nullable=False, default=0.0)
    other_deduction = Column(Float, nullable=False, default=0.0)

    pdf_url = Column(String, nullable=True)
    is_published = Column(Boolean, nullable=False, default=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    user = relationship("User")
