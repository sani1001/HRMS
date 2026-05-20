from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session, joinedload
from typing import List
from app.core.database import get_db
from app.api.dependencies.auth import get_current_user
from app.models.user import User
from app.models.wall_post import WallPost
from app.schemas.wall import WallPostCreate, WallPostResponse

router = APIRouter()


@router.get("/posts", response_model=List[WallPostResponse])
def get_posts(
    skip: int = 0,
    limit: int = 50,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    posts = (
        db.query(WallPost)
        .options(
            joinedload(WallPost.author),
            joinedload(WallPost.target_employee),
        )
        .order_by(WallPost.created_at.desc())
        .offset(skip)
        .limit(limit)
        .all()
    )
    return posts


@router.post("/posts", response_model=WallPostResponse, status_code=201)
def create_post(
    payload: WallPostCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    post = WallPost(
        author_id=current_user.id,
        target_employee_id=payload.target_employee_id,
        content=payload.content,
        post_type=payload.post_type,
    )
    db.add(post)
    db.commit()
    db.refresh(post)
    # reload with relationships
    post = (
        db.query(WallPost)
        .options(joinedload(WallPost.author), joinedload(WallPost.target_employee))
        .filter(WallPost.id == post.id)
        .first()
    )
    return post
