"""
Wall Service — posts, comments, reactions.
"""

from collections import defaultdict
from typing import Optional

from fastapi import HTTPException
from sqlalchemy import func as sqlfunc
from sqlalchemy.orm import Session, joinedload

from app.models.user import User
from app.models.wall_post import WallPost
from app.models.wall_comment import WallComment
from app.models.wall_reaction import WallReaction
from app.schemas.wall import WallPostResponse, WallCommentResponse, WallReactionGroup

ALLOWED_EMOJIS = {"👍", "❤️", "🎉", "👏"}


def _author_dict(user: User) -> dict:
    photo = user.profile.photo_url if user.profile else None
    return {"id": user.id, "first_name": user.first_name, "last_name": user.last_name, "photo_url": photo}


def _reaction_groups(db: Session, post_ids: list[int], current_user_id: int) -> dict[int, list[WallReactionGroup]]:
    if not post_ids:
        return {}
    rows = db.query(WallReaction).filter(WallReaction.post_id.in_(post_ids)).all()
    grouped: dict[int, dict[str, list[int]]] = defaultdict(lambda: defaultdict(list))
    for r in rows:
        grouped[r.post_id][r.emoji].append(r.user_id)
    return {
        post_id: [
            WallReactionGroup(emoji=emoji, count=len(uids), reacted_by_me=current_user_id in uids)
            for emoji, uids in emojis.items()
        ]
        for post_id, emojis in grouped.items()
    }


def get_posts(skip: int, limit: int, current_user_id: int, db: Session) -> list[WallPostResponse]:
    posts = (
        db.query(WallPost)
        .options(
            joinedload(WallPost.author).joinedload(User.profile),
            joinedload(WallPost.target_employee).joinedload(User.profile),
        )
        .order_by(WallPost.created_at.desc())
        .offset(skip).limit(limit).all()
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
    reactions = _reaction_groups(db, post_ids, current_user_id)
    return [
        WallPostResponse(
            id=p.id, author_id=p.author_id, target_employee_id=p.target_employee_id,
            content=p.content, image_url=p.image_url, image_urls=p.image_urls,
            post_type=p.post_type, created_at=p.created_at, author=_author_dict(p.author),
            target_employee=_author_dict(p.target_employee) if p.target_employee else None,
            comment_count=counts.get(p.id, 0),
            reactions=reactions.get(p.id, []),
        )
        for p in posts
    ]


def create_post(
    author_id: int,
    target_employee_id: Optional[int],
    content: str,
    image_url: Optional[str],
    image_urls: Optional[list],
    post_type: str,
    db: Session,
) -> WallPostResponse:
    post = WallPost(
        author_id=author_id, target_employee_id=target_employee_id,
        content=content, image_url=image_url, image_urls=image_urls, post_type=post_type,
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
    return WallPostResponse(
        id=post.id, author_id=post.author_id, target_employee_id=post.target_employee_id,
        content=post.content, image_url=post.image_url, image_urls=post.image_urls,
        post_type=post.post_type, created_at=post.created_at, author=_author_dict(post.author),
        target_employee=_author_dict(post.target_employee) if post.target_employee else None,
        comment_count=0, reactions=[],
    )


def react_to_post(post_id: int, emoji: str, user_id: int, db: Session) -> list[WallReactionGroup]:
    if emoji not in ALLOWED_EMOJIS:
        raise HTTPException(status_code=400, detail="Invalid emoji")
    if not db.query(WallPost).filter(WallPost.id == post_id).first():
        raise HTTPException(status_code=404, detail="Post not found")
    existing = db.query(WallReaction).filter(
        WallReaction.post_id == post_id, WallReaction.user_id == user_id,
    ).first()
    if existing:
        if existing.emoji == emoji:
            db.delete(existing)
        else:
            existing.emoji = emoji
    else:
        db.add(WallReaction(post_id=post_id, user_id=user_id, emoji=emoji))
    db.commit()
    groups = _reaction_groups(db, [post_id], user_id)
    return groups.get(post_id, [])


def get_comments(post_id: int, db: Session) -> list[WallCommentResponse]:
    return (
        db.query(WallComment)
        .options(joinedload(WallComment.author).joinedload(User.profile))
        .filter(WallComment.post_id == post_id)
        .order_by(WallComment.created_at)
        .all()
    )


def add_comment(post_id: int, content: str, author_id: int, db: Session) -> WallCommentResponse:
    if not db.query(WallPost).filter(WallPost.id == post_id).first():
        raise HTTPException(status_code=404, detail="Post not found")
    if not content.strip():
        raise HTTPException(status_code=400, detail="Comment cannot be empty")
    comment = WallComment(post_id=post_id, author_id=author_id, content=content.strip())
    db.add(comment)
    db.commit()
    db.refresh(comment)
    return (
        db.query(WallComment)
        .options(joinedload(WallComment.author).joinedload(User.profile))
        .filter(WallComment.id == comment.id)
        .first()
    )
