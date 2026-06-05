import logging
from datetime import datetime, timezone, timedelta

from apscheduler.schedulers.background import BackgroundScheduler
from apscheduler.triggers.cron import CronTrigger

logger = logging.getLogger(__name__)
_IST = timezone(timedelta(hours=5, minutes=30))


def auto_close_expired_attendance() -> None:
    """
    Close every open attendance shift whose 10:30 AM IST deadline
    (the calendar day after punch-in) has already passed.

    Runs automatically at 10:31 AM IST every day via APScheduler.
    Also executes once on server startup to catch records that were
    missed while the server was offline.
    """
    from app.core.database import SessionLocal
    from app.models.attendance import Attendance
    from app.models.user import User
    from app.utils.email import send_missed_punchout_alert

    now_utc = datetime.now(timezone.utc)
    db = SessionLocal()
    try:
        open_records = (
            db.query(Attendance)
            .filter(
                Attendance.punch_in.isnot(None),
                Attendance.punch_out.is_(None),
            )
            .all()
        )

        closed_count = 0
        for record in open_records:
            pi_utc = record.punch_in
            if pi_utc.tzinfo is None:
                pi_utc = pi_utc.replace(tzinfo=timezone.utc)

            punch_in_ist = pi_utc.astimezone(_IST)
            next_day = punch_in_ist.date() + timedelta(days=1)
            auto_close_utc = datetime(
                next_day.year, next_day.month, next_day.day,
                10, 30, tzinfo=_IST,
            ).astimezone(timezone.utc)

            if now_utc < auto_close_utc:
                continue  # deadline not yet reached, skip

            from app.services.attendance_service import _apply_lunch_deduction
            session_seconds = _apply_lunch_deduction(int((auto_close_utc - pi_utc).total_seconds()))
            record.total_worked_seconds = (record.total_worked_seconds or 0) + session_seconds
            record.punch_out = auto_close_utc
            record.notes = "auto_closed"
            closed_count += 1

            # Send HR alert email
            user = db.query(User).filter(User.id == record.user_id).first()
            if user:
                hr_emails = [
                    u.email for u in db.query(User).filter(
                        User.role == "hr", User.is_active == True  # noqa: E712
                    ).all()
                ]
                employee_name = f"{user.first_name} {user.last_name}"
                pi_str = pi_utc.astimezone(_IST).strftime("%d %b %Y %I:%M %p IST")
                po_str = auto_close_utc.astimezone(_IST).strftime("%d %b %Y %I:%M %p IST")
                raw_hours = (auto_close_utc - pi_utc).total_seconds() / 3600
                try:
                    send_missed_punchout_alert(
                        employee_name, user.email, pi_str, po_str, raw_hours, hr_emails,
                    )
                except Exception as email_exc:
                    logger.warning("Missed punch-out email failed for %s: %s", user.email, email_exc)

        if closed_count:
            db.commit()
            logger.info("Auto-close: closed %d expired shift(s)", closed_count)
        else:
            logger.debug("Auto-close: no expired shifts found")

    except Exception as exc:
        logger.error("Auto-close scheduler error: %s", exc, exc_info=True)
        db.rollback()
    finally:
        db.close()


def start_scheduler() -> BackgroundScheduler:
    """
    Start APScheduler background scheduler.
    Schedules auto_close_expired_attendance to run every day at 10:31 AM IST
    (05:01 UTC). Also runs it once immediately on startup to recover any
    records missed while the server was down.
    """
    scheduler = BackgroundScheduler(timezone="UTC")
    scheduler.add_job(
        auto_close_expired_attendance,
        CronTrigger(hour=5, minute=1, timezone="UTC"),  # 10:31 AM IST
        id="auto_close_attendance",
        replace_existing=True,
        misfire_grace_time=3600,  # still runs if server was briefly offline
    )
    scheduler.start()
    logger.info("APScheduler started — auto-close job runs daily at 10:31 AM IST")

    # Catch-up: close any records that expired while server was offline
    auto_close_expired_attendance()
    return scheduler
