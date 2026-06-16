import logging
from datetime import datetime, timezone, timedelta
from apscheduler.schedulers.background import BackgroundScheduler

logger = logging.getLogger(__name__)

_IST = timezone(timedelta(hours=5, minutes=30))


def _freeze_expired_interns() -> None:
    """Freeze intern accounts that have been active for more than 6 months."""
    from app.core.database import SessionLocal
    from app.models.user import User
    from app.models.employee_profile import EmployeeProfile

    db = SessionLocal()
    try:
        cutoff = datetime.now(_IST).date().replace() - timedelta(days=183)  # ~6 months
        interns = (
            db.query(User)
            .filter(User.role == "intern", User.account_status == "active")
            .all()
        )
        frozen = 0
        for intern in interns:
            # Use date_of_joining from profile if available, else fall back to created_at
            profile = db.query(EmployeeProfile).filter(EmployeeProfile.user_id == intern.id).first()
            join_date = None
            if profile and profile.date_of_joining:
                try:
                    from datetime import date
                    join_date = date.fromisoformat(profile.date_of_joining)
                except ValueError:
                    pass
            if join_date is None and intern.created_at:
                join_date = intern.created_at.astimezone(_IST).date()
            if join_date and join_date <= cutoff:
                intern.account_status = "on_hold"
                frozen += 1
                logger.info("Intern account frozen: %s (joined %s)", intern.email, join_date)
        if frozen:
            db.commit()
            logger.info("Froze %d expired intern account(s)", frozen)
    except Exception:
        logger.exception("Error in _freeze_expired_interns")
        db.rollback()
    finally:
        db.close()


def _send_birthday_reminders() -> None:
    """Send hourly birthday cake-order reminders to HR for employees with birthday today."""
    from app.services.birthday_reminder_service import send_birthday_reminders_if_needed
    send_birthday_reminders_if_needed()


def start_scheduler() -> BackgroundScheduler:
    scheduler = BackgroundScheduler(timezone="Asia/Kolkata")
    # Midnight: freeze intern accounts older than 6 months
    scheduler.add_job(_freeze_expired_interns, "cron", hour=0, minute=0, id="freeze_interns")
    # Every hour 9 AM – 6 PM IST: birthday cake-order reminder to HR
    scheduler.add_job(
        _send_birthday_reminders,
        "cron",
        hour="9-18",
        minute=0,
        id="birthday_reminders",
    )
    scheduler.start()
    logger.info("APScheduler started")
    return scheduler
