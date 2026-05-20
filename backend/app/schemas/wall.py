from pydantic import BaseModel
from datetime import datetime
from typing import Optional


class WallPostCreate(BaseModel):
    content: str
    post_type: str = "update"
    target_employee_id: Optional[int] = None


class WallPostAuthor(BaseModel):
    id: int
    first_name: str
    last_name: str
    model_config = {"from_attributes": True}


class WallPostResponse(BaseModel):
    id: int
    author_id: int
    target_employee_id: Optional[int] = None
    content: str
    post_type: str
    created_at: datetime
    author: WallPostAuthor
    target_employee: Optional[WallPostAuthor] = None

    model_config = {"from_attributes": True}
