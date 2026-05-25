import smtplib
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
import logging
from app.core.config import settings

logger = logging.getLogger(__name__)


def send_email(to: str, subject: str, html_body: str) -> bool:
    if not settings.SMTP_HOST or not settings.SMTP_USER or not settings.SMTP_PASSWORD:
        logger.warning("SMTP not configured — skipping email to %s", to)
        return False
    try:
        msg = MIMEMultipart("alternative")
        msg["Subject"] = subject
        msg["From"] = f"Artelus HRM <{settings.SMTP_FROM}>"
        msg["To"] = to
        msg.attach(MIMEText(html_body, "html", "utf-8"))

        with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=10) as smtp:
            if settings.SMTP_TLS:
                smtp.starttls()
            smtp.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
            # Use SMTP_USER as envelope sender (required by Gmail); SMTP_FROM shows in the display header
            smtp.sendmail(settings.SMTP_USER, [to], msg.as_string())
        logger.info("Email sent to %s: %s", to, subject)
        return True
    except Exception as exc:
        logger.error("Failed to send email to %s: %s", to, exc)
        return False


def _base_html(title: str, body_rows: str) -> str:
    return f"""<!DOCTYPE html>
<html><head><meta charset="utf-8">
<style>
  body {{font-family:Arial,sans-serif;background:#f4f4f4;margin:0;padding:0}}
  .wrap {{max-width:520px;margin:40px auto;background:#fff;border-radius:12px;overflow:hidden;box-shadow:0 4px 20px rgba(0,0,0,.08)}}
  .hdr {{background:linear-gradient(135deg,#F47B35,#E8561E);padding:28px 32px;text-align:center}}
  .hdr h1 {{color:#fff;margin:0;font-size:22px;letter-spacing:1px}}
  .hdr p {{color:rgba(255,255,255,.8);margin:6px 0 0;font-size:13px}}
  .body {{padding:32px}}
  .body p {{color:#444;font-size:14px;line-height:1.7;margin:0 0 16px}}
  .btn {{display:inline-block;background:linear-gradient(135deg,#F47B35,#E8561E);color:#fff;text-decoration:none;padding:13px 32px;border-radius:8px;font-weight:bold;font-size:14px;margin:8px 0 20px}}
  .note {{font-size:12px;color:#888;margin-top:16px}}
  .ftr {{background:#f9f9f9;text-align:center;padding:16px;font-size:11px;color:#aaa;border-top:1px solid #eee}}
</style></head>
<body><div class="wrap">
  <div class="hdr"><h1>Artelus HRM</h1><p>Human Resource Management Portal</p></div>
  <div class="body">{body_rows}</div>
  <div class="ftr">ArtelusHRM Portal &copy; 2005–2026 Artelus. All rights reserved.</div>
</div></body></html>"""


def welcome_email_html(first_name: str, email: str) -> str:
    rows = f"""
<p>Hi <strong>{first_name}</strong>,</p>
<p>Welcome to <strong>Artelus HRM Portal</strong>! Your account has been created successfully.</p>
<p><strong>Login email:</strong> {email}</p>
<p>You can sign in at the portal and update your profile, apply for leave, track attendance, and more.</p>
<p class="note">If you did not register for this account, please contact your HR administrator immediately.</p>"""
    return _base_html("Welcome to Artelus HRM", rows)


def reset_password_email_html(first_name: str, reset_link: str) -> str:
    rows = f"""
<p>Hi <strong>{first_name}</strong>,</p>
<p>We received a request to reset the password for your Artelus HRM account.</p>
<p>Click the button below to set a new password. This link is valid for <strong>1 hour</strong>.</p>
<p style="text-align:center"><a href="{reset_link}" class="btn">Reset My Password</a></p>
<p class="note">If the button doesn't work, copy and paste this link into your browser:<br>{reset_link}</p>
<p class="note">If you did not request a password reset, you can safely ignore this email — your password will not change.</p>"""
    return _base_html("Password Reset Request", rows)
