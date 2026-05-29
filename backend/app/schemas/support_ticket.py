from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime


class TicketCreate(BaseModel):
    category: str
    priority: str = "medium"
    subject: str
    description: Optional[str] = None


class CommentCreate(BaseModel):
    content: str


class CommentOut(BaseModel):
    id: int
    ticket_id: int
    author_id: int
    author_name: str
    content: str
    created_at: datetime

    model_config = {"from_attributes": True}


class TicketOut(BaseModel):
    id: int
    ticket_number: str
    user_id: int
    raised_by_name: str = ""
    raised_by_email: str = ""
    category: str
    priority: str
    subject: str
    description: Optional[str]
    status: str
    created_at: datetime
    updated_at: Optional[datetime]
    comments: List[CommentOut] = []

    model_config = {"from_attributes": True}


class TicketStatusUpdate(BaseModel):
    status: str  # open | in_progress | resolved | closed
