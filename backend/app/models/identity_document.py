from sqlalchemy import Column, Integer, ForeignKey, String, DateTime
from sqlalchemy.sql import func
from sqlalchemy.orm import relationship
from app.core.database import Base

DOCUMENT_TYPES = ["pan", "aadhaar", "voter_id", "driving_license", "passport", "other"]


class IdentityDocument(Base):
    __tablename__ = "identity_documents"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    doc_type = Column(String, nullable=False)  # pan, aadhaar, voter_id, driving_license, passport, other
    doc_number = Column(String, nullable=False)
    doc_label = Column(String, nullable=True)   # custom label if doc_type == "other"
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    user = relationship("User", back_populates="identity_documents")
