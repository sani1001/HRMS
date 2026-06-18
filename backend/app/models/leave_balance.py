from sqlalchemy import Column, Integer, ForeignKey, UniqueConstraint
from sqlalchemy.orm import relationship
from app.core.database import Base


class LeaveBalance(Base):
    __tablename__ = "leave_balances"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    year = Column(Integer, nullable=False)

    casual_total = Column(Integer, default=5, nullable=False)
    casual_used = Column(Integer, default=0, nullable=False)

    sick_total = Column(Integer, default=5, nullable=False)
    sick_used = Column(Integer, default=0, nullable=False)

    # Paid/earned leave — 0 until employee completes 1 year of service
    paid_total = Column(Integer, default=0, nullable=False)
    paid_used = Column(Integer, default=0, nullable=False)
    paid_carry_forward = Column(Integer, default=0, nullable=False)

    # Floating holidays — employees may avail any 2 per year
    floating_total = Column(Integer, default=2, nullable=False)
    floating_used = Column(Integer, default=0, nullable=False)

    user = relationship("User", back_populates="leave_balances")

    __table_args__ = (
        UniqueConstraint("user_id", "year", name="uq_leave_balance_user_year"),
    )
