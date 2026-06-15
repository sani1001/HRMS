from sqlalchemy.orm import Session


def push(db: Session, user_id: int, title: str, body: str, notif_type: str, related_id: int | None = None) -> None:
    """Create a notification row. Caller is responsible for db.commit()."""
    from app.models.notification import Notification
    notif = Notification(
        user_id=user_id,
        title=title,
        body=body,
        notif_type=notif_type,
        related_id=related_id,
    )
    db.add(notif)
