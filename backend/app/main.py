from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from app.core.config import settings
from app.core.database import engine, Base, SessionLocal
from app.api.v1.router import api_router
import app.models.user  # noqa: F401
import app.models.attendance  # noqa: F401
import app.models.employee_profile  # noqa: F401
import app.models.leave  # noqa: F401
import app.models.wall_post  # noqa: F401
import app.models.identity_document  # noqa: F401
import app.models.registration_token  # noqa: F401
import logging

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

ADMIN_EMAIL = "admin@artelus.com"
ADMIN_USERNAME = "admin"
ADMIN_PASSWORD = "Admin@2026"


def _migrate_db() -> None:
    """Add columns that may be missing from pre-existing tables."""
    migrations = [
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS role VARCHAR NOT NULL DEFAULT 'employee'",
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS is_system BOOLEAN NOT NULL DEFAULT FALSE",
    ]
    with engine.connect() as conn:
        for stmt in migrations:
            try:
                conn.execute(text(stmt))
                conn.commit()
            except Exception as exc:
                logger.warning("Migration skipped (%s): %s", stmt[:60], exc)


def _seed_admin() -> None:
    """Ensure the protected system admin account always exists with correct attributes."""
    from app.core.security import hash_password
    from app.models.user import User

    db = SessionLocal()
    try:
        existing = db.query(User).filter(User.email == ADMIN_EMAIL).first()
        if existing:
            changed = False
            if existing.role != "admin":
                existing.role = "admin"
                changed = True
            if not existing.is_system:
                existing.is_system = True
                changed = True
            if not existing.is_active:
                existing.is_active = True
                changed = True
            if changed:
                db.commit()
                logger.info("System admin account corrected: %s", ADMIN_EMAIL)
            return
        admin = User(
            email=ADMIN_EMAIL,
            username=ADMIN_USERNAME,
            first_name="System",
            last_name="Admin",
            hashed_password=hash_password(ADMIN_PASSWORD),
            role="admin",
            is_system=True,
        )
        db.add(admin)
        db.commit()
        logger.info("System admin account created: %s", ADMIN_EMAIL)
    finally:
        db.close()


Base.metadata.create_all(bind=engine)
_migrate_db()
_seed_admin()

app = FastAPI(
    title="Orange HRM API",
    version="1.0.0",
    openapi_url=f"{settings.API_V1_STR}/openapi.json",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.BACKEND_CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    logger.error(f"Unhandled error on {request.method} {request.url}: {exc}", exc_info=True)
    return JSONResponse(status_code=500, content={"detail": str(exc) or "Internal server error"})


app.include_router(api_router, prefix=settings.API_V1_STR)


@app.get("/health")
def health_check():
    return {"status": "ok"}
