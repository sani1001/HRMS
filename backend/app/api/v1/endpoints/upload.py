import uuid
from fastapi import APIRouter, Depends, UploadFile, File, HTTPException
from pydantic import BaseModel
from app.api.dependencies.auth import get_current_user
from app.models.user import User
from app.core.storage import upload_file
from app.core.permissions import validate_document_upload

router = APIRouter()

MAX_SIZE_MB      = 5
MAX_BILL_SIZE_MB = 3

ALLOWED_IMG   = {"jpeg", "png"}
ALLOWED_BILL  = {"pdf", "jpeg", "png"}


class UploadResponse(BaseModel):
    url: str
    filename: str


@router.post("/photo", response_model=UploadResponse)
async def upload_photo(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
):
    data = await file.read()
    if len(data) > MAX_SIZE_MB * 1024 * 1024:
        raise HTTPException(status_code=400, detail=f"File too large (max {MAX_SIZE_MB} MB)")

    ext = validate_document_upload(data, ALLOWED_IMG)
    object_name = f"photos/{current_user.id}/{uuid.uuid4().hex}.{ext}"
    content_type = "image/jpeg" if ext == "jpg" else f"image/{ext}"
    url = upload_file(object_name, data, content_type)
    return UploadResponse(url=url, filename=file.filename or object_name)


@router.post("/bill", response_model=UploadResponse)
async def upload_bill(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
):
    data = await file.read()
    if len(data) > MAX_BILL_SIZE_MB * 1024 * 1024:
        raise HTTPException(status_code=400, detail=f"File too large (max {MAX_BILL_SIZE_MB} MB)")

    ext = validate_document_upload(data, ALLOWED_BILL)
    content_type = "application/pdf" if ext == "pdf" else ("image/jpeg" if ext == "jpg" else "image/png")
    object_name = f"bills/{current_user.id}/{uuid.uuid4().hex}.{ext}"
    url = upload_file(object_name, data, content_type)
    return UploadResponse(url=url, filename=file.filename or object_name)


@router.post("/wall-image", response_model=UploadResponse)
async def upload_wall_image(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
):
    data = await file.read()
    if len(data) > MAX_SIZE_MB * 1024 * 1024:
        raise HTTPException(status_code=400, detail=f"File too large (max {MAX_SIZE_MB} MB)")

    ext = validate_document_upload(data, ALLOWED_IMG)
    content_type = "image/jpeg" if ext == "jpg" else f"image/{ext}"
    object_name = f"wall-images/{uuid.uuid4().hex}.{ext}"
    url = upload_file(object_name, data, content_type)
    return UploadResponse(url=url, filename=file.filename or object_name)
