from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from typing import List

from app.core.database import get_db
from app.api.dependencies.auth import get_current_user
from app.models.user import User
from app.schemas.wall import (
    WallPostCreate, WallPostResponse, WallCommentCreate,
    WallCommentResponse, WallReactionGroup, WallReactRequest,
)
from app.services import wall_service

router = APIRouter()


@router.get("/posts", response_model=List[WallPostResponse])
def get_posts(
    skip: int = 0,
    limit: int = 50,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return wall_service.get_posts(skip, limit, current_user.id, db)


@router.post("/posts", response_model=WallPostResponse, status_code=201)
def create_post(
    payload: WallPostCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return wall_service.create_post(
        current_user.id, payload.target_employee_id,
        payload.content, payload.image_url, payload.image_urls, payload.post_type, db,
    )


@router.post("/posts/{post_id}/react", response_model=List[WallReactionGroup])
def react_to_post(
    post_id: int,
    payload: WallReactRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return wall_service.react_to_post(post_id, payload.emoji, current_user.id, db)


@router.get("/posts/{post_id}/comments", response_model=List[WallCommentResponse])
def get_comments(
    post_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return wall_service.get_comments(post_id, db)


@router.post("/posts/{post_id}/comments", response_model=WallCommentResponse, status_code=201)
def add_comment(
    post_id: int,
    payload: WallCommentCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return wall_service.add_comment(post_id, payload.content, current_user.id, db)
