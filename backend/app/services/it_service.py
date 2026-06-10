"""
IT Support Service — ticket creation, listing, comments, status updates.
"""

from typing import Optional
from datetime import timezone
import datetime

from fastapi import HTTPException
from sqlalchemy import func
from sqlalchemy.orm import Session, joinedload

from app.models.user import User
from app.models.support_ticket import SupportTicket, TicketComment
from app.schemas.support_ticket import TicketOut, CommentOut

ALLOWED_STATUSES = {"open", "in_progress", "resolved", "closed"}
IT_MANAGER_ROLES = {"it_manager", "product_owner", "admin"}


def it_team_emails(db: Session) -> list[str]:
    users = db.query(User).filter(
        User.role.in_(IT_MANAGER_ROLES),
        User.is_active == True,  # noqa: E712
    ).all()
    return [u.email for u in users if u.email]


def build_ticket_out(ticket: SupportTicket) -> TicketOut:
    comments = [
        CommentOut(
            id=c.id,
            ticket_id=c.ticket_id,
            author_id=c.author_id,
            author_name=f"{c.author.first_name} {c.author.last_name}" if c.author else "Unknown",
            content=c.content,
            created_at=c.created_at,
        )
        for c in ticket.comments
    ]
    raiser = ticket.user
    return TicketOut(
        id=ticket.id,
        ticket_number=ticket.ticket_number,
        user_id=ticket.user_id,
        raised_by_name=f"{raiser.first_name} {raiser.last_name}" if raiser else "Unknown",
        raised_by_email=raiser.email if raiser else "",
        category=ticket.category,
        priority=ticket.priority,
        subject=ticket.subject,
        description=ticket.description,
        status=ticket.status,
        created_at=ticket.created_at,
        updated_at=ticket.updated_at,
        comments=comments,
    )


def next_ticket_number(db: Session) -> str:
    count = db.query(func.count(SupportTicket.id)).scalar() or 0
    return f"IT-{count + 1:03d}"


def create_ticket(user: User, category: str, priority: str, subject: str, description: str, db: Session) -> TicketOut:
    from app.utils.email import send_it_ticket_notification
    ticket = SupportTicket(
        ticket_number=next_ticket_number(db),
        user_id=user.id,
        category=category,
        priority=priority,
        subject=subject,
        description=description,
        status="open",
    )
    db.add(ticket)
    db.commit()
    db.refresh(ticket)

    it_emails = it_team_emails(db)
    if it_emails:
        now_str = datetime.datetime.now(timezone.utc).strftime("%d %b %Y, %I:%M %p UTC")
        for it_email in it_emails:
            send_it_ticket_notification(
                ticket_number=ticket.ticket_number,
                employee_name=f"{user.first_name} {user.last_name}",
                employee_email=user.email,
                category=category,
                priority=priority,
                subject=subject,
                description=description or "",
                submitted_at=now_str,
                it_team_email=it_email,
                ticket_id=ticket.id,
            )
    return build_ticket_out(ticket)


def list_my_tickets(user_id: int, db: Session) -> list[TicketOut]:
    tickets = (
        db.query(SupportTicket)
        .options(
            joinedload(SupportTicket.comments).joinedload(TicketComment.author),
            joinedload(SupportTicket.user),
        )
        .filter(SupportTicket.user_id == user_id)
        .order_by(SupportTicket.created_at.desc())
        .all()
    )
    return [build_ticket_out(t) for t in tickets]


def list_all_tickets(
    status: Optional[str],
    priority: Optional[str],
    category: Optional[str],
    db: Session,
) -> list[TicketOut]:
    q = db.query(SupportTicket).options(
        joinedload(SupportTicket.comments).joinedload(TicketComment.author),
        joinedload(SupportTicket.user),
    )
    if status:
        q = q.filter(SupportTicket.status == status)
    if priority:
        q = q.filter(SupportTicket.priority == priority)
    if category:
        q = q.filter(SupportTicket.category == category)
    return [build_ticket_out(t) for t in q.order_by(SupportTicket.created_at.desc()).all()]


def get_ticket_stats(db: Session) -> dict:
    stats: dict[str, int] = {}
    for s in ALLOWED_STATUSES:
        stats[s] = db.query(func.count(SupportTicket.id)).filter(SupportTicket.status == s).scalar() or 0
    stats["total"] = sum(stats.values())
    return stats


def get_ticket(ticket_id: int, current_user: User, db: Session) -> TicketOut:
    ticket = (
        db.query(SupportTicket)
        .options(joinedload(SupportTicket.comments).joinedload(TicketComment.author))
        .filter(SupportTicket.id == ticket_id)
        .first()
    )
    if not ticket:
        raise HTTPException(status_code=404, detail="Ticket not found")
    if ticket.user_id != current_user.id and current_user.role not in IT_MANAGER_ROLES and current_user.role not in ("hr",):
        raise HTTPException(status_code=403, detail="Not authorized")
    return build_ticket_out(ticket)


def update_ticket_status(ticket_id: int, status: str, current_user: User, db: Session) -> TicketOut:
    if status not in ALLOWED_STATUSES:
        raise HTTPException(status_code=400, detail=f"Invalid status. Allowed: {ALLOWED_STATUSES}")
    ticket = (
        db.query(SupportTicket)
        .options(joinedload(SupportTicket.comments).joinedload(TicketComment.author))
        .filter(SupportTicket.id == ticket_id)
        .first()
    )
    if not ticket:
        raise HTTPException(status_code=404, detail="Ticket not found")
    if ticket.user_id != current_user.id and current_user.role not in IT_MANAGER_ROLES and current_user.role not in ("hr",):
        raise HTTPException(status_code=403, detail="Not authorized")
    ticket.status = status
    db.commit()
    db.refresh(ticket)
    return build_ticket_out(ticket)


def add_ticket_comment(ticket_id: int, content: str, current_user: User, db: Session) -> CommentOut:
    from app.utils.email import send_it_ticket_comment_notification
    from app.core.permissions import require_ticket_access
    ticket = (
        db.query(SupportTicket)
        .options(joinedload(SupportTicket.user))
        .filter(SupportTicket.id == ticket_id)
        .first()
    )
    if not ticket:
        raise HTTPException(status_code=404, detail="Ticket not found")
    require_ticket_access(current_user, ticket)
    if ticket.status == "closed":
        raise HTTPException(status_code=400, detail="Cannot add comments to a closed ticket")

    comment = TicketComment(ticket_id=ticket_id, author_id=current_user.id, content=content)
    db.add(comment)
    db.commit()
    db.refresh(comment)

    commenter_name = f"{current_user.first_name} {current_user.last_name}"
    commenter_is_it = current_user.role in IT_MANAGER_ROLES
    if commenter_is_it:
        if ticket.user and ticket.user.id != current_user.id:
            send_it_ticket_comment_notification(
                ticket_number=ticket.ticket_number,
                ticket_subject=ticket.subject,
                category=ticket.category,
                commenter_name=commenter_name,
                comment_content=content,
                employee_name=f"{ticket.user.first_name} {ticket.user.last_name}",
                employee_email=ticket.user.email,
                ticket_id=ticket_id,
            )
    else:
        for it_email in it_team_emails(db):
            send_it_ticket_comment_notification(
                ticket_number=ticket.ticket_number,
                ticket_subject=ticket.subject,
                category=ticket.category,
                commenter_name=commenter_name,
                comment_content=content,
                employee_name=f"{ticket.user.first_name} {ticket.user.last_name}" if ticket.user else "Employee",
                employee_email=it_email,
                ticket_id=ticket_id,
            )

    return CommentOut(
        id=comment.id,
        ticket_id=comment.ticket_id,
        author_id=comment.author_id,
        author_name=commenter_name,
        content=comment.content,
        created_at=comment.created_at,
    )


def delete_ticket(ticket_id: int, db: Session) -> dict:
    ticket = db.query(SupportTicket).filter(SupportTicket.id == ticket_id).first()
    if not ticket:
        raise HTTPException(status_code=404, detail="Ticket not found")
    if ticket.status not in ("resolved", "closed"):
        raise HTTPException(status_code=400, detail="Only resolved or closed tickets can be deleted")
    db.delete(ticket)
    db.commit()
    return {"status": "deleted"}
