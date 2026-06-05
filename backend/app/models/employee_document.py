from sqlalchemy import Column, Integer, ForeignKey, String, DateTime
from sqlalchemy.sql import func
from sqlalchemy.orm import relationship
from app.core.database import Base

EMPLOYEE_DOC_TYPES = [
    "aadhaar_card",
    "voter_id",
    "pan_card",
    "driving_license",
    "passport",
    "offer_letter_signed",
    "bank_statement",
    "educational_certificate",
    "experience_letter",
    "other",
]

DOC_TYPE_LABELS = {
    "aadhaar_card": "Aadhaar Card",
    "voter_id": "Voter ID",
    "pan_card": "PAN Card",
    "driving_license": "Driving License",
    "passport": "Passport",
    "offer_letter_signed": "Signed Offer Letter",
    "bank_statement": "Bank Statement",
    "educational_certificate": "Educational Certificate",
    "experience_letter": "Experience Letter",
    "other": "Other",
}


class EmployeeDocument(Base):
    __tablename__ = "employee_documents"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    doc_type = Column(String, nullable=False)
    doc_label = Column(String, nullable=True)  # used when doc_type == "other"
    original_filename = Column(String, nullable=True)
    file_url = Column(String, nullable=False)
    uploaded_at = Column(DateTime(timezone=True), server_default=func.now())

    user = relationship("User", back_populates="employee_documents")
