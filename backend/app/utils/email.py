import smtplib
import logging
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
from app.core.config import settings

logger = logging.getLogger(__name__)


def send_email(to: list[str], subject: str, html_body: str) -> None:
    if not settings.SMTP_HOST or not settings.SMTP_USER:
        logger.warning("SMTP not configured — skipping email to %s", to)
        return
    try:
        msg = MIMEMultipart("alternative")
        msg["Subject"] = subject
        msg["From"] = settings.SMTP_FROM
        msg["To"] = ", ".join(to)
        msg.attach(MIMEText(html_body, "html"))

        with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT) as server:
            server.ehlo()
            if settings.SMTP_TLS:
                server.starttls()
            if settings.SMTP_USER and settings.SMTP_PASSWORD:
                server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
            server.sendmail(settings.SMTP_FROM, to, msg.as_string())
        logger.info("Email sent to %s: %s", to, subject)
    except Exception as exc:
        logger.error("Failed to send email: %s", exc)


def send_resignation_notification(employee_name: str, employee_email: str, reason: str | None, recipient_emails: list[str]) -> None:
    reason_text = reason or "No reason provided."
    subject = f"Resignation Submitted — {employee_name}"
    body = f"""
    <div style="font-family:sans-serif;max-width:600px;margin:auto;padding:24px;background:#f9f9f9;border-radius:8px;">
      <h2 style="color:#E8561E;">Resignation Notice</h2>
      <p><strong>{employee_name}</strong> ({employee_email}) has submitted their resignation.</p>
      <p><strong>Reason:</strong> {reason_text}</p>
      <p>Please log in to the HRMS Portal to review and accept or note this resignation.</p>
      <hr style="border:none;border-top:1px solid #ddd;margin:16px 0;" />
      <p style="color:#888;font-size:12px;">ArtelusHRM Portal — automated notification</p>
    </div>
    """
    send_email(recipient_emails, subject, body)


def send_resignation_accepted(employee_name: str, employee_email: str, notice_end_date: str) -> None:
    subject = "Your Resignation Has Been Accepted"
    body = f"""
    <div style="font-family:sans-serif;max-width:600px;margin:auto;padding:24px;background:#f9f9f9;border-radius:8px;">
      <h2 style="color:#E8561E;">Resignation Accepted</h2>
      <p>Dear <strong>{employee_name}</strong>,</p>
      <p>Your resignation has been accepted. Your notice period will end on <strong>{notice_end_date}</strong>.</p>
      <p>You may withdraw your resignation before that date from the Exit Formality page.</p>
      <hr style="border:none;border-top:1px solid #ddd;margin:16px 0;" />
      <p style="color:#888;font-size:12px;">ArtelusHRM Portal — automated notification</p>
    </div>
    """
    send_email([employee_email], subject, body)


def send_resignation_withdrawn(employee_name: str, employee_email: str, recipient_emails: list[str]) -> None:
    subject = f"Resignation Withdrawn — {employee_name}"
    body = f"""
    <div style="font-family:sans-serif;max-width:600px;margin:auto;padding:24px;background:#f9f9f9;border-radius:8px;">
      <h2 style="color:#2563EB;">Resignation Withdrawn</h2>
      <p><strong>{employee_name}</strong> ({employee_email}) has withdrawn their resignation and will continue employment.</p>
      <hr style="border:none;border-top:1px solid #ddd;margin:16px 0;" />
      <p style="color:#888;font-size:12px;">ArtelusHRM Portal — automated notification</p>
    </div>
    """
    send_email([employee_email] + recipient_emails, subject, body)
