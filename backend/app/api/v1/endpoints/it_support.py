from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from typing import Optional

from app.core.database import get_db
from app.api.dependencies.auth import get_current_user
from app.models.user import User
from app.schemas.support_ticket import TicketCreate, TicketOut, TicketStatusUpdate, CommentCreate, CommentOut
from app.services import it_service

router = APIRouter()

IT_MANAGER_ROLES = {"it_manager", "product_owner", "admin"}


def _require_it_manager(current_user: User = Depends(get_current_user)) -> User:
    if current_user.role not in IT_MANAGER_ROLES:
        raise HTTPException(status_code=403, detail="IT Manager access required")
    return current_user


@router.post("/", response_model=TicketOut)
def create_ticket(
    payload: TicketCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return it_service.create_ticket(
        current_user, payload.category, payload.priority,
        payload.subject, payload.description, db,
    )


@router.get("/my", response_model=list[TicketOut])
def my_tickets(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return it_service.list_my_tickets(current_user.id, db)


@router.get("/all", response_model=list[TicketOut])
def all_tickets(
    status: Optional[str] = Query(None),
    priority: Optional[str] = Query(None),
    category: Optional[str] = Query(None),
    current_user: User = Depends(_require_it_manager),
    db: Session = Depends(get_db),
):
    return it_service.list_all_tickets(status, priority, category, db)


@router.get("/stats")
def ticket_stats(current_user: User = Depends(_require_it_manager), db: Session = Depends(get_db)):
    return it_service.get_ticket_stats(db)


@router.delete("/{ticket_id}")
def delete_ticket(ticket_id: int, current_user: User = Depends(_require_it_manager), db: Session = Depends(get_db)):
    return it_service.delete_ticket(ticket_id, db)


@router.get("/{ticket_id}", response_model=TicketOut)
def get_ticket(ticket_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return it_service.get_ticket(ticket_id, current_user, db)


@router.patch("/{ticket_id}/status", response_model=TicketOut)
def update_status(
    ticket_id: int,
    payload: TicketStatusUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return it_service.update_ticket_status(ticket_id, payload.status, current_user, db)


@router.post("/{ticket_id}/comments", response_model=CommentOut)
def add_comment(
    ticket_id: int,
    payload: CommentCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return it_service.add_ticket_comment(ticket_id, payload.content, current_user, db)
