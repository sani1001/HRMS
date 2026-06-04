import uuid
import imghdr
from fastapi import APIRouter, Depends, UploadFile, File, HTTPException
from pydantic import BaseModel
from app.api.dependencies.auth import get_current_user
from app.models.user import User
from app.core.storage import upload_file

router = APIRouter()

ALLOWED_IMG_TYPES = {"jpeg", "png", "gif", "webp"}
ALLOWED_BILL_CONTENT_TYPES = {
    "application/pdf": "pdf",
    "image/jpeg": "jpg",
    "image/jpg": "jpg",
    "image/png": "png",
}
MAX_SIZE_MB = 5
MAX_BILL_SIZE_MB = 3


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

    img_type = imghdr.what(None, h=data)
    if img_type not in ALLOWED_IMG_TYPES:
        raise HTTPException(status_code=400, detail="Only JPEG, PNG, GIF, WEBP images are allowed")

    ext = img_type if img_type != "jpeg" else "jpg"
    object_name = f"photos/{current_user.id}/{uuid.uuid4().hex}.{ext}"
    content_type = f"image/{img_type}"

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

    content_type = (file.content_type or "").lower()
    ext = ALLOWED_BILL_CONTENT_TYPES.get(content_type)
    if not ext:
        raise HTTPException(
            status_code=400,
            detail="Only PDF, JPG, and PNG files are allowed for bills",
        )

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

    img_type = imghdr.what(None, h=data)
    if img_type not in ALLOWED_IMG_TYPES:
        raise HTTPException(status_code=400, detail="Only JPEG, PNG, GIF, WEBP images are allowed")

    ext = img_type if img_type != "jpeg" else "jpg"
    object_name = f"wall-images/{uuid.uuid4().hex}.{ext}"
    url = upload_file(object_name, data, f"image/{img_type}")
    return UploadResponse(url=url, filename=file.filename or object_name)
