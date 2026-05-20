import uuid
import imghdr
from fastapi import APIRouter, Depends, UploadFile, File, HTTPException
from pydantic import BaseModel
from app.api.dependencies.auth import get_current_user
from app.models.user import User
from app.core.storage import upload_file

router = APIRouter()

ALLOWED_TYPES = {"jpeg", "png", "gif", "webp"}
MAX_SIZE_MB = 5


class UploadResponse(BaseModel):
    url: str


@router.post("/photo", response_model=UploadResponse)
async def upload_photo(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
):
    data = await file.read()
    if len(data) > MAX_SIZE_MB * 1024 * 1024:
        raise HTTPException(status_code=400, detail=f"File too large (max {MAX_SIZE_MB} MB)")

    img_type = imghdr.what(None, h=data)
    if img_type not in ALLOWED_TYPES:
        raise HTTPException(status_code=400, detail="Only JPEG, PNG, GIF, WEBP images are allowed")

    ext = img_type if img_type != "jpeg" else "jpg"
    object_name = f"photos/{current_user.id}/{uuid.uuid4().hex}.{ext}"
    content_type = f"image/{img_type}"

    url = upload_file(object_name, data, content_type)
    return UploadResponse(url=url)
