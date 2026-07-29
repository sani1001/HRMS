from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.util import get_remote_address
from slowapi.errors import RateLimitExceeded
from sqlalchemy import text
from app.core.config import settings
from app.core.database import engine, Base, SessionLocal
from app.api.v1.router import api_router

# Global rate limiter — shared across the app
limiter = Limiter(key_func=get_remote_address)
import app.models.user  # noqa: F401
import app.models.attendance  # noqa: F401
import app.models.employee_profile  # noqa: F401
import app.models.leave  # noqa: F401
import app.models.wall_post  # noqa: F401
import app.models.registration_token  # noqa: F401
import app.models.resignation  # noqa: F401
import app.models.wall_comment  # noqa: F401
import app.models.salary_slip  # noqa: F401
import app.models.reimbursement  # noqa: F401
import app.models.password_reset_token  # noqa: F401
import app.models.support_ticket  # noqa: F401
import app.models.recruitment  # noqa: F401
import app.models.vendor  # noqa: F401
import app.models.pm_project  # noqa: F401
import app.models.pm_team  # noqa: F401
import app.models.pm_assignment  # noqa: F401
import app.models.pm_task  # noqa: F401
import app.models.leave_balance  # noqa: F401
import app.models.email_otp  # noqa: F401
import app.models.holiday  # noqa: F401
import app.models.wall_reaction  # noqa: F401
import app.models.form16  # noqa: F401
import app.models.notification  # noqa: F401
import app.models.birthday_reminder  # noqa: F401
import app.models.attendance_comment  # noqa: F401
import app.models.comp_off_request  # noqa: F401
import logging

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

ADMIN_EMAIL = settings.ADMIN_EMAIL
ADMIN_USERNAME = settings.ADMIN_USERNAME
ADMIN_PASSWORD = settings.ADMIN_PASSWORD


def _migrate_db() -> None:
    """Add columns that may be missing from pre-existing tables."""
    migrations = [
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS role VARCHAR NOT NULL DEFAULT 'employee'",
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS is_system BOOLEAN NOT NULL DEFAULT FALSE",
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS account_status VARCHAR NOT NULL DEFAULT 'active'",
        "ALTER TABLE registration_tokens ADD COLUMN IF NOT EXISTS email VARCHAR NOT NULL DEFAULT ''",
        "ALTER TABLE attendance ADD COLUMN IF NOT EXISTS ip_address VARCHAR",
        "ALTER TABLE attendance ADD COLUMN IF NOT EXISTS location VARCHAR",
        "ALTER TABLE attendance ADD COLUMN IF NOT EXISTS notes VARCHAR",
        "ALTER TABLE attendance ADD COLUMN IF NOT EXISTS total_worked_seconds INTEGER NOT NULL DEFAULT 0",
        "ALTER TABLE attendance ADD COLUMN IF NOT EXISTS hr_status VARCHAR",
        "ALTER TABLE attendance ADD COLUMN IF NOT EXISTS work_mode VARCHAR",
        "ALTER TABLE employee_profiles ADD COLUMN IF NOT EXISTS upi_id VARCHAR",
        "ALTER TABLE employee_profiles ADD COLUMN IF NOT EXISTS gender VARCHAR",
        "ALTER TABLE salary_slips ADD COLUMN IF NOT EXISTS pdf_url VARCHAR",
        "ALTER TABLE candidates ADD COLUMN IF NOT EXISTS position VARCHAR",
        "ALTER TABLE candidates ADD COLUMN IF NOT EXISTS offer_letter_released BOOLEAN NOT NULL DEFAULT FALSE",
        "ALTER TABLE candidates ADD COLUMN IF NOT EXISTS expected_joining_date VARCHAR",
        "ALTER TABLE vendors ADD COLUMN IF NOT EXISTS purpose TEXT",
        "ALTER TABLE vendors ADD COLUMN IF NOT EXISTS billing VARCHAR NOT NULL DEFAULT 'Monthly'",
        "ALTER TABLE vendors ADD COLUMN IF NOT EXISTS rating INTEGER NOT NULL DEFAULT 0",
        "ALTER TABLE vendors ADD COLUMN IF NOT EXISTS docs INTEGER NOT NULL DEFAULT 0",
        "ALTER TABLE employee_profiles ADD COLUMN IF NOT EXISTS date_of_joining VARCHAR",
        "ALTER TABLE employee_profiles ADD COLUMN IF NOT EXISTS bank_name VARCHAR",
        "ALTER TABLE employee_profiles ADD COLUMN IF NOT EXISTS account_number VARCHAR",
        "ALTER TABLE employee_profiles ADD COLUMN IF NOT EXISTS ifsc_code VARCHAR",
        "ALTER TABLE employee_profiles ADD COLUMN IF NOT EXISTS branch_name VARCHAR",
        "ALTER TABLE employee_profiles ADD COLUMN IF NOT EXISTS emergency_contact_name VARCHAR",
        "ALTER TABLE employee_profiles ADD COLUMN IF NOT EXISTS emergency_contact_phone VARCHAR",
        "ALTER TABLE reimbursements ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ",
        "ALTER TABLE wall_posts ADD COLUMN IF NOT EXISTS image_url VARCHAR",
        "ALTER TABLE wall_posts ADD COLUMN IF NOT EXISTS image_urls JSONB",
        "ALTER TABLE leaves ADD COLUMN IF NOT EXISTS working_days INTEGER",
        "ALTER TABLE leaves ADD COLUMN IF NOT EXISTS destination VARCHAR",
        "ALTER TABLE leaves ADD COLUMN IF NOT EXISTS document_url VARCHAR",
        "ALTER TABLE leave_balances ADD COLUMN IF NOT EXISTS floating_total INTEGER NOT NULL DEFAULT 2",
        "ALTER TABLE leave_balances ADD COLUMN IF NOT EXISTS floating_used INTEGER NOT NULL DEFAULT 0",
        "ALTER TABLE leave_balances ADD COLUMN IF NOT EXISTS paid_carry_forward INTEGER NOT NULL DEFAULT 0",
        """CREATE TABLE IF NOT EXISTS wall_reactions (
            id SERIAL PRIMARY KEY,
            post_id INTEGER NOT NULL REFERENCES wall_posts(id) ON DELETE CASCADE,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            emoji VARCHAR NOT NULL,
            created_at TIMESTAMPTZ DEFAULT NOW(),
            CONSTRAINT uq_wall_reaction_post_user UNIQUE (post_id, user_id)
        )""",
        "CREATE INDEX IF NOT EXISTS ix_wall_reactions_post_id ON wall_reactions(post_id)",
        "ALTER TABLE vendors ADD COLUMN IF NOT EXISTS contract_url VARCHAR",
        """CREATE TABLE IF NOT EXISTS employee_documents (
            id SERIAL PRIMARY KEY,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            doc_type VARCHAR NOT NULL,
            doc_label VARCHAR,
            original_filename VARCHAR,
            file_url VARCHAR NOT NULL,
            uploaded_at TIMESTAMPTZ DEFAULT NOW()
        )""",
        "CREATE INDEX IF NOT EXISTS ix_employee_documents_user_id ON employee_documents(user_id)",
        "ALTER TABLE holidays ADD COLUMN IF NOT EXISTS is_floating BOOLEAN NOT NULL DEFAULT FALSE",
        """CREATE TABLE IF NOT EXISTS form16 (
            id SERIAL PRIMARY KEY,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            fy_year VARCHAR NOT NULL,
            file_url VARCHAR NOT NULL,
            original_filename VARCHAR,
            is_published BOOLEAN NOT NULL DEFAULT FALSE,
            uploaded_at TIMESTAMPTZ DEFAULT NOW()
        )""",
        "CREATE INDEX IF NOT EXISTS ix_form16_user_id ON form16(user_id)",
        """CREATE TABLE IF NOT EXISTS notifications (
            id SERIAL PRIMARY KEY,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            title VARCHAR NOT NULL,
            body VARCHAR NOT NULL,
            notif_type VARCHAR NOT NULL,
            is_read BOOLEAN NOT NULL DEFAULT FALSE,
            related_id INTEGER,
            created_at TIMESTAMPTZ DEFAULT NOW()
        )""",
        "CREATE INDEX IF NOT EXISTS ix_notifications_user_id ON notifications(user_id)",
        """CREATE TABLE IF NOT EXISTS attendance_comments (
            id SERIAL PRIMARY KEY,
            attendance_id INTEGER NOT NULL REFERENCES attendance(id) ON DELETE CASCADE,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            comment TEXT NOT NULL,
            created_at TIMESTAMPTZ DEFAULT NOW()
        )""",
        "CREATE INDEX IF NOT EXISTS ix_attendance_comments_attendance_id ON attendance_comments(attendance_id)",
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS employee_id VARCHAR",
        "CREATE UNIQUE INDEX IF NOT EXISTS ix_users_employee_id ON users(employee_id) WHERE employee_id IS NOT NULL",
        # Half-day leave support — balances and day counts must hold 0.5 increments.
        "ALTER TABLE leave_balances ALTER COLUMN casual_total TYPE DOUBLE PRECISION USING casual_total::double precision",
        "ALTER TABLE leave_balances ALTER COLUMN casual_used TYPE DOUBLE PRECISION USING casual_used::double precision",
        "ALTER TABLE leave_balances ALTER COLUMN sick_total TYPE DOUBLE PRECISION USING sick_total::double precision",
        "ALTER TABLE leave_balances ALTER COLUMN sick_used TYPE DOUBLE PRECISION USING sick_used::double precision",
        "ALTER TABLE leave_balances ALTER COLUMN paid_total TYPE DOUBLE PRECISION USING paid_total::double precision",
        "ALTER TABLE leave_balances ALTER COLUMN paid_used TYPE DOUBLE PRECISION USING paid_used::double precision",
        "ALTER TABLE leave_balances ALTER COLUMN paid_carry_forward TYPE DOUBLE PRECISION USING paid_carry_forward::double precision",
        "ALTER TABLE leave_balances ALTER COLUMN floating_total TYPE DOUBLE PRECISION USING floating_total::double precision",
        "ALTER TABLE leave_balances ALTER COLUMN floating_used TYPE DOUBLE PRECISION USING floating_used::double precision",
        "ALTER TABLE leave_balances ADD COLUMN IF NOT EXISTS comp_off_total DOUBLE PRECISION NOT NULL DEFAULT 0",
        "ALTER TABLE leave_balances ADD COLUMN IF NOT EXISTS comp_off_used DOUBLE PRECISION NOT NULL DEFAULT 0",
        "ALTER TABLE leaves ALTER COLUMN working_days TYPE DOUBLE PRECISION USING working_days::double precision",
        "ALTER TABLE leaves ADD COLUMN IF NOT EXISTS is_half_day BOOLEAN NOT NULL DEFAULT FALSE",
        "ALTER TABLE leaves ADD COLUMN IF NOT EXISTS half_day_session VARCHAR",
        # Comp Off — auto-requested when an employee punches in on a weekend, HR-approved.
        """CREATE TABLE IF NOT EXISTS comp_off_requests (
            id SERIAL PRIMARY KEY,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            worked_date DATE NOT NULL,
            status VARCHAR NOT NULL DEFAULT 'pending',
            created_at TIMESTAMPTZ DEFAULT NOW(),
            reviewed_at TIMESTAMPTZ,
            reviewed_by INTEGER REFERENCES users(id),
            CONSTRAINT uq_comp_off_request_user_date UNIQUE (user_id, worked_date)
        )""",
        "CREATE INDEX IF NOT EXISTS ix_comp_off_requests_user_id ON comp_off_requests(user_id)",
        # Resignation workflow rework — PM/HR raise on an employee's behalf,
        # routed through HR then Admin (or straight to Admin for a PM target).
        "ALTER TABLE resignations ADD COLUMN IF NOT EXISTS raised_by_id INTEGER REFERENCES users(id)",
        "ALTER TABLE resignations ADD COLUMN IF NOT EXISTS hr_approved_at TIMESTAMPTZ",
        "ALTER TABLE resignations ALTER COLUMN status SET DEFAULT 'pending_hr'",
        # Per-office (Bangalore / Kolkata) holiday calendars.
        "ALTER TABLE holidays ADD COLUMN IF NOT EXISTS location VARCHAR",
        "ALTER TABLE employee_profiles ADD COLUMN IF NOT EXISTS work_location VARCHAR",
        # Recruitment pipeline: interviewer assignment, offer letter, rejection rating, history.
        "ALTER TABLE candidates ADD COLUMN IF NOT EXISTS interviewer_id INTEGER REFERENCES users(id)",
        "ALTER TABLE candidates ADD COLUMN IF NOT EXISTS offer_letter_url VARCHAR",
        "ALTER TABLE candidates ADD COLUMN IF NOT EXISTS offer_ctc VARCHAR",
        "ALTER TABLE candidates ADD COLUMN IF NOT EXISTS offer_manager VARCHAR",
        "ALTER TABLE candidates ADD COLUMN IF NOT EXISTS rejection_rating INTEGER",
        "ALTER TABLE candidates ADD COLUMN IF NOT EXISTS interview_date VARCHAR",
        "ALTER TABLE candidates ALTER COLUMN status SET DEFAULT 'cv'",
        """CREATE TABLE IF NOT EXISTS candidate_history (
            id SERIAL PRIMARY KEY,
            candidate_id INTEGER NOT NULL REFERENCES candidates(id) ON DELETE CASCADE,
            text VARCHAR NOT NULL,
            created_at TIMESTAMPTZ DEFAULT NOW()
        )""",
        "CREATE INDEX IF NOT EXISTS ix_candidate_history_candidate_id ON candidate_history(candidate_id)",
    ]
    with engine.connect() as conn:
        for stmt in migrations:
            try:
                conn.execute(text(stmt))
                conn.commit()
            except Exception as exc:
                logger.warning("Migration skipped (%s): %s", stmt[:60], exc)


def _seed_admin() -> None:
    """Ensure the default product-owner account exists and has the correct role."""
    from app.core.security import hash_password
    from app.models.user import User

    db = SessionLocal()
    try:
        existing = db.query(User).filter(User.email == ADMIN_EMAIL).first()
        if existing:
            changed = False
            if existing.role not in ("product_owner", "admin"):
                existing.role = "product_owner"
                changed = True
            elif existing.role == "admin":
                existing.role = "product_owner"
                changed = True
            if not existing.is_system:
                existing.is_system = True
                changed = True
            if not existing.is_active:
                existing.is_active = True
                changed = True
            if existing.first_name != "Super" or existing.last_name != "Admin":
                existing.first_name = "Super"
                existing.last_name = "Admin"
                changed = True
            if changed:
                db.commit()
                logger.info("Default owner account updated: %s", ADMIN_EMAIL)
            return
        owner = User(
            email=ADMIN_EMAIL,
            username=ADMIN_USERNAME,
            first_name="Super",
            last_name="Admin",
            hashed_password=hash_password(ADMIN_PASSWORD),
            role="product_owner",
            is_system=True,
        )
        db.add(owner)
        db.commit()
        logger.info("Default owner account created: %s", ADMIN_EMAIL)
    finally:
        db.close()


def _backfill_employee_ids() -> None:
    """Assign ART### codes to any pre-existing users that predate the column."""
    from app.models.user import User
    from app.services.hr_service import generate_employee_id

    db = SessionLocal()
    try:
        missing = db.query(User).filter(User.employee_id.is_(None)).order_by(User.id).all()
        for u in missing:
            u.employee_id = generate_employee_id(db)
            db.flush()
        if missing:
            db.commit()
            logger.info("Backfilled employee_id for %d user(s)", len(missing))
    finally:
        db.close()


def _seed_holidays() -> None:
    """Seed default holidays for the current year if none exist."""
    from app.models.holiday import Holiday
    from datetime import datetime as _dt
    year = _dt.now().year
    db = SessionLocal()
    try:
        if db.query(Holiday).filter(Holiday.year == year).count() > 0:
            return
        defaults = [
            ("Republic Day", f"{year}-01-26", "National Holiday"),
            ("Holi", f"{year}-03-14", "Festival"),
            ("Good Friday", f"{year}-04-18", "National Holiday"),
            ("Ambedkar Jayanti", f"{year}-04-14", "National Holiday"),
            ("Labour Day", f"{year}-05-01", "National Holiday"),
            ("Independence Day", f"{year}-08-15", "National Holiday"),
            ("Gandhi Jayanti", f"{year}-10-02", "National Holiday"),
            ("Diwali", f"{year}-10-20", "Festival"),
            ("Kannada Rajyotsava", f"{year}-11-01", "State Holiday"),
            ("Christmas", f"{year}-12-25", "Festival"),
        ]
        for name, date, htype in defaults:
            db.add(Holiday(name=name, date=date, type=htype, year=year))
        db.commit()
        logger.info("Seeded %d default holidays for %d", len(defaults), year)
    finally:
        db.close()


try:
    Base.metadata.create_all(bind=engine)
except Exception as _create_exc:
    # Two uvicorn workers racing to create tables simultaneously can trigger a
    # UniqueViolation on the SERIAL sequence. The winning worker already created
    # the table — the losing worker can safely continue; tables will exist.
    logger.warning("create_all skipped (parallel-worker race — tables already exist): %s", _create_exc)
_migrate_db()
_seed_admin()
_backfill_employee_ids()
_seed_holidays()

from app.core.scheduler import start_scheduler
start_scheduler()

app = FastAPI(
    title="Artelus HRM API",
    version="1.0.0",
    # Docs/schema routes are fully disabled — no /docs, /redoc, or
    # openapi.json endpoint exists at all, so there's nothing to expose
    # regardless of network-level access rules.
    docs_url=None,
    redoc_url=None,
    openapi_url=None,
)

app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.BACKEND_CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["X-Refreshed-Token"],
)


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    # Log full details server-side; never expose internals to the client.
    logger.error("Unhandled error on %s %s: %s", request.method, request.url, exc, exc_info=True)
    return JSONResponse(status_code=500, content={"detail": "Internal server error"})


app.include_router(api_router, prefix=settings.API_V1_STR)


@app.get("/health")
def health_check():
    return {"status": "ok"}
