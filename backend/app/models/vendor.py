from sqlalchemy import Column, Integer, String, Text, DateTime
from sqlalchemy.sql import func
from app.core.database import Base


class Vendor(Base):
    __tablename__ = "vendors"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    category = Column(String, nullable=True)
    purpose = Column(Text, nullable=True)           # why we hired them
    contact_person = Column(String, nullable=True)
    email = Column(String, nullable=True)
    phone = Column(String, nullable=True)
    gstin = Column(String, nullable=True)
    address = Column(Text, nullable=True)
    contract_value = Column(Integer, default=0)     # annual value in INR
    billing = Column(String, default="Monthly")     # Monthly / Quarterly / Annual / Per placement
    contract_start = Column(String, nullable=True)
    contract_end = Column(String, nullable=True)
    status = Column(String, default="active")       # active, expiring, expired, pending, inactive
    rating = Column(Integer, default=0)             # 0-5
    docs = Column(Integer, default=0)
    contract_url = Column(String, nullable=True)
    notes = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
