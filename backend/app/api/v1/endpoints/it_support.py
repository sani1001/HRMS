from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session, joinedload
from sqlalchemy import func
from typing import Optional
from app.core.database import get_db
from app.api.dependencies.auth import get_current_user
from app.models.user import User
from app.models.support_ticket import SupportTicket, TicketComment
from app.schemas.support_ticket import TicketCreate, TicketOut, TicketStatusUpdate, CommentCreate, CommentOut
from app.utils.email import send_it_ticket_notification, send_it_ticket_comment_notification
from app.core.permissions import require_ticket_access
from datetime import timezone
import datetime

router = APIRouter()

ALLOWED_STATUSES = {"open", "in_progress", "resolved", "closed"}
IT_MANAGER_ROLES = {"it_manager", "product_owner", "admin"}


def _require_it_manager(current_user: User = Depends(get_current_user)) -> User:
    if current_user.role not in IT_MANAGER_ROLES:
        raise HTTPException(status_code=403, detail="IT Manager access required")
    return current_user


def _it_team_emails(db: Session) -> list[str]:
    """Return emails of all active IT managers / product owners / admins."""
    users = db.query(User).filter(
        User.role.in_(IT_MANAGER_ROLES),
        User.is_active == True,  # noqa: E712
    ).all()
    return [u.email for u in users if u.email]


def _build_ticket_out(ticket: SupportTicket) -> TicketOut:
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


def _next_ticket_number(db: Session) -> str:
    count = db.query(func.count(SupportTicket.id)).scalar() or 0
    return f"IT-{count + 1:03d}"


@router.post("/", response_model=TicketOut)
def create_ticket(
    payload: TicketCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ticket = SupportTicket(
        ticket_number=_next_ticket_number(db),
        user_id=current_user.id,
        category=payload.category,
        priority=payload.priority,
        subject=payload.subject,
        description=payload.description,
        status="open",
    )
    db.add(ticket)
    db.commit()
    db.refresh(ticket)

    # Load relationships for response
    db.refresh(ticket)

    # Send email alert to all IT team members
    it_emails = _it_team_emails(db)
    if it_emails:
        now_str = datetime.datetime.now(timezone.utc).strftime("%d %b %Y, %I:%M %p UTC")
        for it_email in it_emails:
            send_it_ticket_notification(
                ticket_number=ticket.ticket_number,
                employee_name=f"{current_user.first_name} {current_user.last_name}",
                employee_email=current_user.email,
                category=payload.category,
                priority=payload.priority,
                subject=payload.subject,
                description=payload.description or "",
                submitted_at=now_str,
                it_team_email=it_email,
            )

    return _build_ticket_out(ticket)


@router.get("/my", response_model=list[TicketOut])
def my_tickets(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    tickets = (
        db.query(SupportTicket)
        .options(
            joinedload(SupportTicket.comments).joinedload(TicketComment.author),
            joinedload(SupportTicket.user),
        )
        .filter(SupportTicket.user_id == current_user.id)
        .order_by(SupportTicket.created_at.desc())
        .all()
    )
    return [_build_ticket_out(t) for t in tickets]


@router.get("/all", response_model=list[TicketOut])
def all_tickets(
    status: Optional[str] = Query(None),
    priority: Optional[str] = Query(None),
    category: Optional[str] = Query(None),
    current_user: User = Depends(_require_it_manager),
    db: Session = Depends(get_db),
):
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
    tickets = q.order_by(SupportTicket.created_at.desc()).all()
    return [_build_ticket_out(t) for t in tickets]


@router.get("/stats")
def ticket_stats(
    current_user: User = Depends(_require_it_manager),
    db: Session = Depends(get_db),
):
    stats: dict[str, int] = {}
    for s in ALLOWED_STATUSES:
        stats[s] = db.query(func.count(SupportTicket.id)).filter(SupportTicket.status == s).scalar() or 0
    stats["total"] = sum(stats.values())
    return stats


@router.delete("/{ticket_id}")
def delete_ticket(
    ticket_id: int,
    current_user: User = Depends(_require_it_manager),
    db: Session = Depends(get_db),
):
    ticket = db.query(SupportTicket).filter(SupportTicket.id == ticket_id).first()
    if not ticket:
        raise HTTPException(status_code=404, detail="Ticket not found")
    if ticket.status not in ("resolved", "closed"):
        raise HTTPException(
            status_code=400,
            detail="Only resolved or closed tickets can be deleted",
        )
    db.delete(ticket)
    db.commit()
    return {"status": "deleted"}


@router.get("/{ticket_id}", response_model=TicketOut)
def get_ticket(
    ticket_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ticket = (
        db.query(SupportTicket)
        .options(joinedload(SupportTicket.comments).joinedload(TicketComment.author))
        .filter(SupportTicket.id == ticket_id)
        .first()
    )
    if not ticket:
        raise HTTPException(404, "Ticket not found")
    if ticket.user_id != current_user.id and current_user.role not in IT_MANAGER_ROLES and current_user.role not in ("hr",):
        raise HTTPException(403, "Not authorized")
    return _build_ticket_out(ticket)


@router.patch("/{ticket_id}/status", response_model=TicketOut)
def update_status(
    ticket_id: int,
    payload: TicketStatusUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.status not in ALLOWED_STATUSES:
        raise HTTPException(400, f"Invalid status. Allowed: {ALLOWED_STATUSES}")
    ticket = (
        db.query(SupportTicket)
        .options(joinedload(SupportTicket.comments).joinedload(TicketComment.author))
        .filter(SupportTicket.id == ticket_id)
        .first()
    )
    if not ticket:
        raise HTTPException(404, "Ticket not found")
    if ticket.user_id != current_user.id and current_user.role not in IT_MANAGER_ROLES and current_user.role not in ("hr",):
        raise HTTPException(403, "Not authorized")
    ticket.status = payload.status
    db.commit()
    db.refresh(ticket)
    return _build_ticket_out(ticket)


@router.post("/{ticket_id}/comments", response_model=CommentOut)
def add_comment(
    ticket_id: int,
    payload: CommentCreate,
    current_user: User = Depends(get_current_user),  # any authenticated user can comment
    db: Session = Depends(get_db),
):
    ticket = (
        db.query(SupportTicket)
        .options(joinedload(SupportTicket.user))
        .filter(SupportTicket.id == ticket_id)
        .first()
    )
    if not ticket:
        raise HTTPException(404, "Ticket not found")
    require_ticket_access(current_user, ticket)
    if ticket.status == "closed":
        raise HTTPException(400, "Cannot add comments to a closed ticket")
    comment = TicketComment(
        ticket_id=ticket_id,
        author_id=current_user.id,
        content=payload.content,
    )
    db.add(comment)
    db.commit()
    db.refresh(comment)

    commenter_name = f"{current_user.first_name} {current_user.last_name}"
    commenter_is_it = current_user.role in IT_MANAGER_ROLES

    if commenter_is_it:
        # IT person commented — notify the employee who raised the ticket
        if ticket.user and ticket.user.id != current_user.id:
            send_it_ticket_comment_notification(
                ticket_number=ticket.ticket_number,
                ticket_subject=ticket.subject,
                category=ticket.category,
                commenter_name=commenter_name,
                comment_content=payload.content,
                employee_name=f"{ticket.user.first_name} {ticket.user.last_name}",
                employee_email=ticket.user.email,
            )
    else:
        # Employee commented — notify the IT team
        it_emails = _it_team_emails(db)
        for it_email in it_emails:
            send_it_ticket_comment_notification(
                ticket_number=ticket.ticket_number,
                ticket_subject=ticket.subject,
                category=ticket.category,
                commenter_name=commenter_name,
                comment_content=payload.content,
                employee_name=f"{ticket.user.first_name} {ticket.user.last_name}" if ticket.user else "Employee",
                employee_email=it_email,
            )

    return CommentOut(
        id=comment.id,
        ticket_id=comment.ticket_id,
        author_id=comment.author_id,
        author_name=f"{current_user.first_name} {current_user.last_name}",
        content=comment.content,
        created_at=comment.created_at,
    )
