from sqlalchemy import Column, Integer, String, Boolean, DateTime, ForeignKey
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from app.core.database import Base


class Form16(Base):
    __tablename__ = "form16"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    fy_year = Column(String, nullable=False)        # e.g. "2025-26"
    file_url = Column(String, nullable=False)
    original_filename = Column(String)
    is_published = Column(Boolean, nullable=False, default=False, server_default="false")
    uploaded_at = Column(DateTime(timezone=True), server_default=func.now())

    user = relationship("User", back_populates="form16_docs")
