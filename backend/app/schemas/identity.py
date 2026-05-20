from pydantic import BaseModel
from datetime import datetime
from typing import Optional

DOCUMENT_TYPE_LABELS = {
    "pan": "PAN Card",
    "aadhaar": "Aadhaar Card",
    "voter_id": "Voter ID",
    "driving_license": "Driving Licence",
    "passport": "Passport",
    "other": "Other",
}


class IdentityDocCreate(BaseModel):
    doc_type: str
    doc_number: str
    doc_label: Optional[str] = None


class IdentityDocResponse(BaseModel):
    id: int
    user_id: int
    doc_type: str
    doc_number: str
    doc_label: Optional[str] = None
    created_at: datetime

    model_config = {"from_attributes": True}
