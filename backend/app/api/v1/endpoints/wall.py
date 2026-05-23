from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, joinedload
from sqlalchemy import func as sqlfunc
from typing import List
from app.core.database import get_db
from app.api.dependencies.auth import get_current_user
from app.models.user import User
from app.models.wall_post import WallPost
from app.models.wall_comment import WallComment
from app.models.employee_profile import EmployeeProfile
from app.schemas.wall import WallPostCreate, WallPostResponse, WallCommentCreate, WallCommentResponse


def _author_dict(user: User) -> dict:
    photo = user.profile.photo_url if user.profile else None
    return {"id": user.id, "first_name": user.first_name, "last_name": user.last_name, "photo_url": photo}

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
            joinedload(WallPost.author).joinedload(User.profile),
            joinedload(WallPost.target_employee).joinedload(User.profile),
        )
        .order_by(WallPost.created_at.desc())
        .offset(skip)
        .limit(limit)
        .all()
    )
    if not posts:
        return []

    post_ids = [p.id for p in posts]
    counts = dict(
        db.query(WallComment.post_id, sqlfunc.count(WallComment.id))
        .filter(WallComment.post_id.in_(post_ids))
        .group_by(WallComment.post_id)
        .all()
    )

    result = []
    for p in posts:
        a = p.author
        te = p.target_employee
        result.append(WallPostResponse(
            id=p.id,
            author_id=p.author_id,
            target_employee_id=p.target_employee_id,
            content=p.content,
            post_type=p.post_type,
            created_at=p.created_at,
            author=_author_dict(a),
            target_employee=_author_dict(te) if te else None,
            comment_count=counts.get(p.id, 0),
        ))
    return result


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
    post = (
        db.query(WallPost)
        .options(
            joinedload(WallPost.author).joinedload(User.profile),
            joinedload(WallPost.target_employee).joinedload(User.profile),
        )
        .filter(WallPost.id == post.id)
        .first()
    )
    a = post.author
    te = post.target_employee
    return WallPostResponse(
        id=post.id,
        author_id=post.author_id,
        target_employee_id=post.target_employee_id,
        content=post.content,
        post_type=post.post_type,
        created_at=post.created_at,
        author=_author_dict(a),
        target_employee=_author_dict(te) if te else None,
        comment_count=0,
    )


@router.get("/posts/{post_id}/comments", response_model=List[WallCommentResponse])
def get_comments(
    post_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return (
        db.query(WallComment)
        .options(joinedload(WallComment.author).joinedload(User.profile))
        .filter(WallComment.post_id == post_id)
        .order_by(WallComment.created_at)
        .all()
    )


@router.post("/posts/{post_id}/comments", response_model=WallCommentResponse, status_code=201)
def add_comment(
    post_id: int,
    payload: WallCommentCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not db.query(WallPost).filter(WallPost.id == post_id).first():
        raise HTTPException(status_code=404, detail="Post not found")
    if not payload.content.strip():
        raise HTTPException(status_code=400, detail="Comment cannot be empty")

    comment = WallComment(
        post_id=post_id,
        author_id=current_user.id,
        content=payload.content.strip(),
    )
    db.add(comment)
    db.commit()
    db.refresh(comment)
    return (
        db.query(WallComment)
        .options(joinedload(WallComment.author).joinedload(User.profile))
        .filter(WallComment.id == comment.id)
        .first()
    )
