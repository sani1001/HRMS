import uuid
import logging
from datetime import datetime, timezone, timedelta

logger = logging.getLogger(__name__)

_IST = timezone(timedelta(hours=5, minutes=30))


def send_birthday_reminders_if_needed() -> None:
    """Called hourly by APScheduler. Sends reminder emails to HR for each employee
    whose birthday is today, unless already acknowledged for today."""
    from app.core.database import SessionLocal
    from app.models.birthday_reminder import BirthdayReminder
    from app.models.employee_profile import EmployeeProfile
    from app.models.user import User
    from app.utils.email import send_birthday_reminder_email

    db = SessionLocal()
    try:
        today = datetime.now(_IST).date()

        profiles = db.query(EmployeeProfile).filter(
            EmployeeProfile.date_of_birth.isnot(None)
        ).all()

        birthday_employees = []
        for profile in profiles:
            dob = profile.date_of_birth  # already a date object (Date column)
            if not dob:
                continue
            if dob.month == today.month and dob.day == today.day:
                emp = db.query(User).filter(
                    User.id == profile.user_id,
                    User.is_active == True,  # noqa: E712
                ).first()
                if emp:
                    birthday_employees.append(emp)

        if not birthday_employees:
            return

        hr_users = db.query(User).filter(
            User.role.in_(("hr", "product_owner")),
            User.is_active == True,  # noqa: E712
        ).all()
        hr_emails = [u.email for u in hr_users]

        if not hr_emails:
            logger.info("Birthday reminders: no active HR users found, skipping.")
            return

        for emp in birthday_employees:
            reminder = db.query(BirthdayReminder).filter(
                BirthdayReminder.employee_id == emp.id,
                BirthdayReminder.reminder_date == today,
            ).first()

            if not reminder:
                reminder = BirthdayReminder(
                    employee_id=emp.id,
                    reminder_date=today,
                    acknowledged=False,
                    ack_token=str(uuid.uuid4()),
                )
                db.add(reminder)
                db.commit()
                db.refresh(reminder)

            if reminder.acknowledged:
                logger.info("Birthday reminder for %s already acknowledged, skipping.", emp.email)
                continue

            employee_name = f"{emp.first_name} {emp.last_name}"
            send_birthday_reminder_email(
                employee_name=employee_name,
                hr_emails=hr_emails,
                ack_token=reminder.ack_token,
            )
            logger.info("Birthday reminder sent for %s to %d HR user(s).", employee_name, len(hr_emails))

    except Exception:
        logger.exception("Error in send_birthday_reminders_if_needed")
        db.rollback()
    finally:
        db.close()


def acknowledge_reminder(token: str, db) -> bool:
    """Mark a birthday reminder as acknowledged. Returns True if found, False otherwise."""
    from app.models.birthday_reminder import BirthdayReminder

    reminder = db.query(BirthdayReminder).filter(
        BirthdayReminder.ack_token == token
    ).first()
    if not reminder:
        return False
    if not reminder.acknowledged:
        reminder.acknowledged = True
        reminder.acknowledged_at = datetime.now(timezone.utc)
        db.commit()
    return True
