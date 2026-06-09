from pydantic import BaseModel
from datetime import datetime
from typing import Optional, List


class WallPostCreate(BaseModel):
    content: str
    post_type: str = "update"
    target_employee_id: Optional[int] = None
    image_url: Optional[str] = None
    image_urls: Optional[List[str]] = None


class WallPostAuthor(BaseModel):
    id: int
    first_name: str
    last_name: str
    photo_url: Optional[str] = None
    model_config = {"from_attributes": True}


class WallReactionGroup(BaseModel):
    emoji: str
    count: int
    reacted_by_me: bool


class WallPostResponse(BaseModel):
    id: int
    author_id: int
    target_employee_id: Optional[int] = None
    content: str
    image_url: Optional[str] = None
    image_urls: Optional[List[str]] = None
    post_type: str
    created_at: datetime
    author: WallPostAuthor
    target_employee: Optional[WallPostAuthor] = None
    comment_count: int = 0
    reactions: List[WallReactionGroup] = []

    model_config = {"from_attributes": True}


class WallCommentCreate(BaseModel):
    content: str


class WallCommentResponse(BaseModel):
    id: int
    post_id: int
    author_id: int
    content: str
    created_at: datetime
    author: WallPostAuthor

    model_config = {"from_attributes": True}


class WallReactRequest(BaseModel):
    emoji: str
