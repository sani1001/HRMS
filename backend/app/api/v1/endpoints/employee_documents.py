import uuid
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form
from sqlalchemy.orm import Session
from typing import Optional

from app.core.database import get_db
from app.api.dependencies.auth import get_current_user
from app.models.user import User
from app.models.employee_document import EmployeeDocument, EMPLOYEE_DOC_TYPES, DOC_TYPE_LABELS
from app.core.storage import upload_file
from app.core.permissions import validate_document_upload

router = APIRouter()

MAX_DOC_SIZE_MB = 10
ALLOWED_TYPES = {"pdf", "jpeg", "png"}

_CONTENT_TYPES = {"pdf": "application/pdf", "jpg": "image/jpeg", "png": "image/png"}


def _doc_to_dict(doc: EmployeeDocument) -> dict:
    return {
        "id": doc.id,
        "user_id": doc.user_id,
        "doc_type": doc.doc_type,
        "doc_label": doc.doc_label,
        "original_filename": doc.original_filename,
        "file_url": doc.file_url,
        "uploaded_at": doc.uploaded_at.isoformat() if doc.uploaded_at else None,
    }


@router.get("/")
def list_my_documents(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    docs = (
        db.query(EmployeeDocument)
        .filter(EmployeeDocument.user_id == current_user.id)
        .order_by(EmployeeDocument.uploaded_at.desc())
        .all()
    )
    return [_doc_to_dict(d) for d in docs]


@router.post("/upload")
async def upload_document(
    doc_type: str = Form(...),
    doc_label: Optional[str] = Form(None),
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if doc_type not in EMPLOYEE_DOC_TYPES:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid doc_type. Allowed: {', '.join(EMPLOYEE_DOC_TYPES)}",
        )

    # One document per type (except "other", which is free-form/multi-purpose) —
    # the employee must delete the existing one before uploading a replacement.
    if doc_type != "other":
        existing = db.query(EmployeeDocument).filter(
            EmployeeDocument.user_id == current_user.id,
            EmployeeDocument.doc_type == doc_type,
        ).first()
        if existing:
            label = DOC_TYPE_LABELS.get(doc_type, doc_type)
            raise HTTPException(
                status_code=400,
                detail=f"You've already uploaded a {label}. Delete it first if you want to upload a new one.",
            )

    data = await file.read()
    if len(data) > MAX_DOC_SIZE_MB * 1024 * 1024:
        raise HTTPException(status_code=400, detail=f"File too large (max {MAX_DOC_SIZE_MB} MB)")

    ext = validate_document_upload(data, ALLOWED_TYPES)
    content_type = _CONTENT_TYPES.get(ext, "application/octet-stream")
    object_name = f"employee-docs/{current_user.id}/{doc_type}/{uuid.uuid4().hex}.{ext}"
    url = upload_file(object_name, data, content_type)

    doc = EmployeeDocument(
        user_id=current_user.id,
        doc_type=doc_type,
        doc_label=doc_label if doc_type == "other" else None,
        original_filename=file.filename,
        file_url=url,
    )
    db.add(doc)
    db.commit()
    db.refresh(doc)
    return _doc_to_dict(doc)


@router.delete("/{doc_id}")
def delete_document(
    doc_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doc = db.query(EmployeeDocument).filter(
        EmployeeDocument.id == doc_id,
        EmployeeDocument.user_id == current_user.id,
    ).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    db.delete(doc)
    db.commit()
    return {"status": "deleted"}
