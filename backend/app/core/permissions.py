"""
Centralized authorization helpers.

Every access-control decision should go through one of these functions so
the same rule cannot be forgotten in a second route that touches the same
resource.
"""
from fastapi import HTTPException
from app.models.user import User

# ── Role sets ────────────────────────────────────────────────────────────────

IT_ACCESS_ROLES = frozenset({"it_manager", "product_owner", "admin", "hr"})
PM_ROLES        = frozenset({"project_manager", "product_owner", "admin", "director"})

# Roles that carry elevated system privileges — only product_owner / admin
# should be able to assign these.
PRIVILEGED_ROLES   = frozenset({"product_owner", "admin", "it_manager",
                                 "project_manager", "director"})
SUPER_ADMIN_ROLES  = frozenset({"product_owner", "admin"})

# Roles that HR is allowed to assign (cannot escalate beyond these)
HR_ASSIGNABLE_ROLES = frozenset({"employee", "intern"})

# Roles allowed to change a profile's gender (once already set) or the
# designation via the self-service profile endpoint.
SENSITIVE_FIELD_EDIT_ROLES = frozenset({"admin", "product_owner"})

# Roles allowed to change a profile's department or date of joining via the
# self-service profile endpoint.
HR_FIELD_EDIT_ROLES = frozenset({"hr", "product_owner"})


# ── IT ticket ────────────────────────────────────────────────────────────────

def can_access_ticket(user: User, ticket) -> bool:
    """Ticket owner or IT/HR/admin may read, comment, or update a ticket."""
    return ticket.user_id == user.id or user.role in IT_ACCESS_ROLES


def require_ticket_access(user: User, ticket) -> None:
    if not can_access_ticket(user, ticket):
        raise HTTPException(status_code=403, detail="Not authorized to access this ticket")


# ── PM tasks ─────────────────────────────────────────────────────────────────

def can_access_task(user: User, task, db) -> bool:
    """Task assignee, PM roles, or a project team member may interact with a task."""
    if user.role in PM_ROLES:
        return True
    if task.assignee_id == user.id:
        return True
    # Check project membership
    from app.models.pm_assignment import EmployeeAssignment
    return db.query(EmployeeAssignment).filter(
        EmployeeAssignment.project_id == task.project_id,
        EmployeeAssignment.user_id == user.id,
    ).first() is not None


def require_task_access(user: User, task, db) -> None:
    if not can_access_task(user, task, db):
        raise HTTPException(status_code=403, detail="Not authorized to access this task")


# ── Role assignment ───────────────────────────────────────────────────────────

def validate_role_assignment(actor: User, new_role: str) -> None:
    """
    HR may only set roles within HR_ASSIGNABLE_ROLES.
    Only product_owner / admin may assign privileged roles.
    """
    if new_role in PRIVILEGED_ROLES and actor.role not in SUPER_ADMIN_ROLES:
        raise HTTPException(
            status_code=403,
            detail=f"Only Product Owner or Admin can assign the '{new_role}' role.",
        )
    if actor.role == "hr" and new_role not in HR_ASSIGNABLE_ROLES:
        raise HTTPException(
            status_code=403,
            detail=f"HR can only assign roles: {', '.join(sorted(HR_ASSIGNABLE_ROLES))}.",
        )


# ── File uploads ─────────────────────────────────────────────────────────────

# Magic-byte signatures for allowed file types
_MAGIC_BYTES: dict[str, bytes] = {
    "pdf":  b"%PDF",
    "jpeg": b"\xff\xd8\xff",
    "png":  b"\x89PNG",
}

_CONTENT_TYPE_MAP: dict[str, str] = {
    "application/pdf": "pdf",
    "image/jpeg":      "jpeg",
    "image/jpg":       "jpeg",
    "image/png":       "png",
}


def detect_file_type(data: bytes) -> str | None:
    """Return normalised file type ('pdf', 'jpeg', 'png') from magic bytes, or None."""
    for ftype, magic in _MAGIC_BYTES.items():
        if data[:len(magic)] == magic:
            return ftype
    return None


def validate_document_upload(data: bytes, allowed: set[str]) -> str:
    """
    Validate uploaded bytes against magic bytes (not client content-type).
    Returns the detected file extension.
    Raises HTTPException 400 if the file type is not allowed.
    """
    detected = detect_file_type(data)
    if detected not in allowed:
        readable = ", ".join(sorted(allowed)).upper()
        raise HTTPException(
            status_code=400,
            detail=f"Invalid file type. Only {readable} files are accepted "
                   f"(detected: {detected or 'unknown'}).",
        )
    ext_map = {"pdf": "pdf", "jpeg": "jpg", "png": "png"}
    return ext_map[detected]
