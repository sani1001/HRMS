from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List
from app.core.database import get_db
from app.api.dependencies.auth import get_current_user
from app.models.user import User
from app.models.identity_document import IdentityDocument
from app.schemas.identity import IdentityDocCreate, IdentityDocResponse

router = APIRouter()


@router.get("/", response_model=List[IdentityDocResponse])
def list_documents(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return db.query(IdentityDocument).filter(IdentityDocument.user_id == current_user.id).all()


@router.post("/", response_model=IdentityDocResponse, status_code=201)
def add_document(
    payload: IdentityDocCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doc = IdentityDocument(
        user_id=current_user.id,
        doc_type=payload.doc_type,
        doc_number=payload.doc_number,
        doc_label=payload.doc_label,
    )
    db.add(doc)
    db.commit()
    db.refresh(doc)
    return doc


@router.put("/{doc_id}", response_model=IdentityDocResponse)
def update_document(
    doc_id: int,
    payload: IdentityDocCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doc = db.query(IdentityDocument).filter(
        IdentityDocument.id == doc_id,
        IdentityDocument.user_id == current_user.id,
    ).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    doc.doc_type = payload.doc_type
    doc.doc_number = payload.doc_number
    doc.doc_label = payload.doc_label
    db.commit()
    db.refresh(doc)
    return doc


@router.delete("/{doc_id}", status_code=204)
def delete_document(
    doc_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doc = db.query(IdentityDocument).filter(
        IdentityDocument.id == doc_id,
        IdentityDocument.user_id == current_user.id,
    ).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    db.delete(doc)
    db.commit()
