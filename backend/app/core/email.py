import smtplib
import threading
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
import logging
from app.core.config import settings

def _action_btn(url: str, label: str) -> str:
    return f'<p style="text-align:center"><a href="{url}" class="btn">{label}</a></p><p class="note" style="text-align:center">Or copy this link into your browser:<br><a href="{url}" style="color:#F47B35;word-break:break-all;">{url}</a></p>'

logger = logging.getLogger(__name__)


def send_email(to: str, subject: str, html_body: str, background: bool = True) -> bool:
    """
    Send an email. The Gmail SMTP handshake alone (connect+STARTTLS+login)
    takes ~1.5s+, and this is called synchronously from request handlers, so
    by default the actual send happens on a background thread and the
    request isn't held up waiting on it. Pass background=False for the rare
    case where the caller needs a real synchronous success/failure signal
    (e.g. reporting "OTP email failed to send" back to the user).
    """
    if not settings.SMTP_HOST or not settings.SMTP_USER or not settings.SMTP_PASSWORD:
        logger.warning("SMTP not configured — skipping email to %s", to)
        return False

    def _send() -> bool:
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

    if not background:
        return _send()

    threading.Thread(target=_send, daemon=True).start()
    return True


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
<p style="text-align:center"><a href="{reset_link}" class="btn" style="display:inline-block;background:linear-gradient(135deg,#F47B35,#E8561E);color:#ffffff;text-decoration:none;padding:13px 32px;border-radius:8px;font-weight:bold;font-size:14px;margin:8px 0 20px">Reset My Password</a></p>
<p class="note">If the button doesn't work, copy and paste this link into your browser:<br><a href="{reset_link}" style="color:#fff;word-break:break-all;">{reset_link}</a></p>
<p class="note">If you did not request a password reset, you can safely ignore this email — your password will not change.</p>"""
    return _base_html("Password Reset Request", rows)


def leave_status_email_html(first_name: str, leave_type: str, start_date: str, end_date: str, days: int, status: str) -> str:
    color = "#16a34a" if status == "approved" else "#dc2626"
    badge = f'<span style="background:{color}15;color:{color};border:1px solid {color}40;border-radius:20px;padding:3px 12px;font-size:12px;font-weight:bold;text-transform:uppercase;">{status}</span>'
    rows = f"""
<p>Hi <strong>{first_name}</strong>,</p>
<p>Your leave request has been <strong>{status}</strong>.</p>
<table style="width:100%;border-collapse:collapse;margin:16px 0;font-size:13px;">
  <tr><td style="padding:8px 0;color:#777;width:140px;">Application Type</td><td style="padding:8px 0;font-weight:bold;color:#333;">{leave_type.replace('_', ' ').title()}</td></tr>
  <tr><td style="padding:8px 0;color:#777;border-top:1px solid #f0f0f0;">From</td><td style="padding:8px 0;color:#333;border-top:1px solid #f0f0f0;">{start_date}</td></tr>
  <tr><td style="padding:8px 0;color:#777;border-top:1px solid #f0f0f0;">To</td><td style="padding:8px 0;color:#333;border-top:1px solid #f0f0f0;">{end_date}</td></tr>
  <tr><td style="padding:8px 0;color:#777;border-top:1px solid #f0f0f0;">Days</td><td style="padding:8px 0;color:#333;border-top:1px solid #f0f0f0;">{days}</td></tr>
  <tr><td style="padding:8px 0;color:#777;border-top:1px solid #f0f0f0;">Status</td><td style="padding:8px 0;border-top:1px solid #f0f0f0;">{badge}</td></tr>
</table>
{_action_btn(f"{settings.FRONTEND_URL}/leave", "View My Leaves")}"""
    return _base_html(f"Leave Request {status.title()}", rows)


def new_leave_request_email_html(employee_name: str, leave_type: str, start_date: str, end_date: str, days: int, reason: str | None) -> str:
    reason_row = f'<tr><td style="padding:8px 0;color:#777;border-top:1px solid #f0f0f0;">Reason</td><td style="padding:8px 0;color:#333;border-top:1px solid #f0f0f0;">{reason or "Not provided"}</td></tr>' if reason else ""
    rows = f"""
<p>A new leave request has been submitted and requires your approval.</p>
<table style="width:100%;border-collapse:collapse;margin:16px 0;font-size:13px;">
  <tr><td style="padding:8px 0;color:#777;width:140px;">Employee</td><td style="padding:8px 0;font-weight:bold;color:#333;">{employee_name}</td></tr>
  <tr><td style="padding:8px 0;color:#777;border-top:1px solid #f0f0f0;">Application Type</td><td style="padding:8px 0;color:#333;border-top:1px solid #f0f0f0;">{leave_type.replace('_', ' ').title()}</td></tr>
  <tr><td style="padding:8px 0;color:#777;border-top:1px solid #f0f0f0;">From</td><td style="padding:8px 0;color:#333;border-top:1px solid #f0f0f0;">{start_date}</td></tr>
  <tr><td style="padding:8px 0;color:#777;border-top:1px solid #f0f0f0;">To</td><td style="padding:8px 0;color:#333;border-top:1px solid #f0f0f0;">{end_date}</td></tr>
  <tr><td style="padding:8px 0;color:#777;border-top:1px solid #f0f0f0;">Days</td><td style="padding:8px 0;color:#333;border-top:1px solid #f0f0f0;">{days}</td></tr>
  {reason_row}
</table>
{_action_btn(f"{settings.FRONTEND_URL}/hr/leaves", "Review Leave Request")}"""
    return _base_html("New Leave Request", rows)


def comp_off_request_email_html(employee_name: str, worked_date: str) -> str:
    rows = f"""
<p><strong>Action Required.</strong> <strong>{employee_name}</strong> punched in on <strong>{worked_date}</strong> (a weekend) and a Comp Off request has been raised for approval.</p>
<table style="width:100%;border-collapse:collapse;margin:16px 0;font-size:13px;">
  <tr><td style="padding:8px 0;color:#777;width:140px;">Employee</td><td style="padding:8px 0;font-weight:bold;color:#333;">{employee_name}</td></tr>
  <tr><td style="padding:8px 0;color:#777;border-top:1px solid #f0f0f0;">Date Worked</td><td style="padding:8px 0;color:#333;border-top:1px solid #f0f0f0;">{worked_date}</td></tr>
</table>
<p class="note">Approving this request credits one Comp Off day to the employee's leave balance.</p>
{_action_btn(f"{settings.FRONTEND_URL}/hr/leaves", "Review Comp Off Request")}"""
    return _base_html(f"Comp Off Request — {employee_name}", rows)


_RESIGNATION_EVENT_META: dict[str, tuple[str, str, str]] = {
    # event -> (headline, color, portal path)
    "submitted":      ("A resignation request has been raised.", "#F47B35", "/hr/exit"),
    "hr_approved":    ("HR approved the resignation — final Admin approval is now needed.", "#2563EB", "/hr/exit"),
    "hr_rejected":    ("The resignation request was rejected by HR.", "#dc2626", "/hr/exit"),
    "admin_approved": ("The resignation has been approved. Notice period has started.", "#16a34a", "/hr/exit"),
    "admin_rejected": ("The resignation request was rejected by Admin.", "#dc2626", "/hr/exit"),
}


def resignation_event_email_html(
    employee_name: str,
    raised_by_name: str,
    event: str,
    notice_end_date: str | None = None,
    reason: str | None = None,
) -> str:
    headline, color, path = _RESIGNATION_EVENT_META.get(event, ("Resignation status update.", "#F47B35", "/hr/exit"))
    notice_row = (
        f'<tr><td style="padding:8px 0;color:#777;border-top:1px solid #f0f0f0;">Notice Ends</td>'
        f'<td style="padding:8px 0;font-weight:bold;color:#16a34a;border-top:1px solid #f0f0f0;">{notice_end_date}</td></tr>'
        if notice_end_date else ""
    )
    reason_row = (
        f'<tr><td style="padding:8px 0;color:#777;border-top:1px solid #f0f0f0;">Reason</td>'
        f'<td style="padding:8px 0;color:#333;border-top:1px solid #f0f0f0;">{reason}</td></tr>'
        if reason else ""
    )
    rows = f"""
<p style="color:{color};font-weight:bold;">{headline}</p>
<table style="width:100%;border-collapse:collapse;margin:16px 0;font-size:13px;">
  <tr><td style="padding:8px 0;color:#777;width:140px;">Employee</td><td style="padding:8px 0;font-weight:bold;color:#333;">{employee_name}</td></tr>
  <tr><td style="padding:8px 0;color:#777;border-top:1px solid #f0f0f0;">Raised By</td><td style="padding:8px 0;color:#333;border-top:1px solid #f0f0f0;">{raised_by_name}</td></tr>
  {notice_row}
  {reason_row}
</table>
{_action_btn(f"{settings.FRONTEND_URL}{path}", "View Exit Requests")}"""
    return _base_html(f"Resignation Update — {employee_name}", rows)


def salary_published_email_html(first_name: str, month: str, year: int, gross: float, net: float, month_num: int = 0) -> str:
    slip_url = f"{settings.FRONTEND_URL}/finance?section=salary&month={month_num}&year={year}" if month_num else f"{settings.FRONTEND_URL}/finance?section=salary"
    rows = f"""
<p>Hi <strong>{first_name}</strong>,</p>
<p>Your salary slip for <strong>{month} {year}</strong> has been published and is now available in your portal.</p>
<table style="width:100%;border-collapse:collapse;margin:16px 0;font-size:13px;">
  <tr><td style="padding:8px 0;color:#777;width:140px;">Period</td><td style="padding:8px 0;font-weight:bold;color:#333;">{month} {year}</td></tr>
  <tr><td style="padding:8px 0;color:#777;border-top:1px solid #f0f0f0;">Gross Pay</td><td style="padding:8px 0;color:#333;border-top:1px solid #f0f0f0;">&#8377;{gross:,.2f}</td></tr>
  <tr><td style="padding:8px 0;color:#777;border-top:1px solid #f0f0f0;">Net Pay</td><td style="padding:8px 0;font-weight:bold;color:#16a34a;border-top:1px solid #f0f0f0;">&#8377;{net:,.2f}</td></tr>
</table>
{_action_btn(slip_url, "View Salary Slip")}"""
    return _base_html("Salary Slip Available", rows)




def leave_manager_notify_html(employee_name: str, leave_type: str, start_date: str, end_date: str, days: int, reason: str | None) -> str:
    lt = leave_type.replace("_", " ").title()
    r_row = f'<tr><td style="padding:8px 0;color:#777;border-top:1px solid #f0f0f0;">Reason</td><td style="padding:8px 0;color:#333;border-top:1px solid #f0f0f0;">{reason or "Not provided"}</td></tr>'
    rows = f"""
<p>This is an <strong>FYI notification</strong>. Your team member <strong>{employee_name}</strong> has applied for leave.</p>
<table style="width:100%;border-collapse:collapse;margin:16px 0;font-size:13px;">
  <tr><td style="padding:8px 0;color:#777;width:140px;">Employee</td><td style="padding:8px 0;font-weight:bold;color:#333;">{employee_name}</td></tr>
  <tr><td style="padding:8px 0;color:#777;border-top:1px solid #f0f0f0;">Application Type</td><td style="padding:8px 0;color:#333;border-top:1px solid #f0f0f0;">{lt}</td></tr>
  <tr><td style="padding:8px 0;color:#777;border-top:1px solid #f0f0f0;">From</td><td style="padding:8px 0;color:#333;border-top:1px solid #f0f0f0;">{start_date}</td></tr>
  <tr><td style="padding:8px 0;color:#777;border-top:1px solid #f0f0f0;">To</td><td style="padding:8px 0;color:#333;border-top:1px solid #f0f0f0;">{end_date}</td></tr>
  <tr><td style="padding:8px 0;color:#777;border-top:1px solid #f0f0f0;">Days</td><td style="padding:8px 0;color:#333;border-top:1px solid #f0f0f0;">{days}</td></tr>
  {r_row}
</table>
<p class="note">No action needed. The Project Manager will review this request.</p>
{_action_btn(f"{settings.FRONTEND_URL}/pm/leaves", "View Leave Requests")}"""
    return _base_html(f"Leave Request — {employee_name} (FYI)", rows)


def leave_pm_action_html(employee_name: str, leave_type: str, start_date: str, end_date: str, days: int, reason: str | None) -> str:
    lt = leave_type.replace("_", " ").title()
    r_row = f'<tr><td style="padding:8px 0;color:#777;border-top:1px solid #f0f0f0;">Reason</td><td style="padding:8px 0;color:#333;border-top:1px solid #f0f0f0;">{reason or "Not provided"}</td></tr>'
    rows = f"""
<p><strong>Action Required.</strong> <strong>{employee_name}</strong> has applied for leave and requires your approval.</p>
<table style="width:100%;border-collapse:collapse;margin:16px 0;font-size:13px;">
  <tr><td style="padding:8px 0;color:#777;width:140px;">Employee</td><td style="padding:8px 0;font-weight:bold;color:#333;">{employee_name}</td></tr>
  <tr><td style="padding:8px 0;color:#777;border-top:1px solid #f0f0f0;">Application Type</td><td style="padding:8px 0;color:#333;border-top:1px solid #f0f0f0;">{lt}</td></tr>
  <tr><td style="padding:8px 0;color:#777;border-top:1px solid #f0f0f0;">From</td><td style="padding:8px 0;color:#333;border-top:1px solid #f0f0f0;">{start_date}</td></tr>
  <tr><td style="padding:8px 0;color:#777;border-top:1px solid #f0f0f0;">To</td><td style="padding:8px 0;color:#333;border-top:1px solid #f0f0f0;">{end_date}</td></tr>
  <tr><td style="padding:8px 0;color:#777;border-top:1px solid #f0f0f0;">Days</td><td style="padding:8px 0;color:#333;border-top:1px solid #f0f0f0;">{days}</td></tr>
  {r_row}
</table>
{_action_btn(f"{settings.FRONTEND_URL}/pm/leaves", "Approve / Reject Leave")}"""
    return _base_html(f"Leave Approval Required — {employee_name}", rows)


def leave_pm_decision_to_hr_html(employee_name: str, pm_name: str, leave_type: str, start_date: str, end_date: str, days: int) -> str:
    lt = leave_type.replace("_", " ").title()
    rows = f"""
<p>Project Manager <strong>{pm_name}</strong> has approved a leave request. <strong>HR final approval</strong> is now required.</p>
<table style="width:100%;border-collapse:collapse;margin:16px 0;font-size:13px;">
  <tr><td style="padding:8px 0;color:#777;width:140px;">Employee</td><td style="padding:8px 0;font-weight:bold;color:#333;">{employee_name}</td></tr>
  <tr><td style="padding:8px 0;color:#777;border-top:1px solid #f0f0f0;">Approved By</td><td style="padding:8px 0;color:#333;border-top:1px solid #f0f0f0;">{pm_name} (Project Manager)</td></tr>
  <tr><td style="padding:8px 0;color:#777;border-top:1px solid #f0f0f0;">Application Type</td><td style="padding:8px 0;color:#333;border-top:1px solid #f0f0f0;">{lt}</td></tr>
  <tr><td style="padding:8px 0;color:#777;border-top:1px solid #f0f0f0;">From</td><td style="padding:8px 0;color:#333;border-top:1px solid #f0f0f0;">{start_date}</td></tr>
  <tr><td style="padding:8px 0;color:#777;border-top:1px solid #f0f0f0;">To</td><td style="padding:8px 0;color:#333;border-top:1px solid #f0f0f0;">{end_date}</td></tr>
  <tr><td style="padding:8px 0;color:#777;border-top:1px solid #f0f0f0;">Days</td><td style="padding:8px 0;color:#333;border-top:1px solid #f0f0f0;">{days}</td></tr>
</table>
{_action_btn(f"{settings.FRONTEND_URL}/hr/leaves", "Review & Give Final Approval")}"""
    return _base_html(f"PM Approved — HR Action Needed ({employee_name})", rows)


def leave_pm_rejected_html(first_name: str, leave_type: str, start_date: str, end_date: str, days: int) -> str:
    lt = leave_type.replace("_", " ").title()
    rows = f"""
<p>Hi <strong>{first_name}</strong>,</p>
<p>Your leave request has been <strong>rejected by your Project Manager</strong>.</p>
<table style="width:100%;border-collapse:collapse;margin:16px 0;font-size:13px;">
  <tr><td style="padding:8px 0;color:#777;width:140px;">Application Type</td><td style="padding:8px 0;font-weight:bold;color:#333;">{lt}</td></tr>
  <tr><td style="padding:8px 0;color:#777;border-top:1px solid #f0f0f0;">From</td><td style="padding:8px 0;color:#333;border-top:1px solid #f0f0f0;">{start_date}</td></tr>
  <tr><td style="padding:8px 0;color:#777;border-top:1px solid #f0f0f0;">To</td><td style="padding:8px 0;color:#333;border-top:1px solid #f0f0f0;">{end_date}</td></tr>
  <tr><td style="padding:8px 0;color:#777;border-top:1px solid #f0f0f0;">Days</td><td style="padding:8px 0;color:#333;border-top:1px solid #f0f0f0;">{days}</td></tr>
</table>
<p>Please contact your Project Manager for more information.</p>
{_action_btn(f"{settings.FRONTEND_URL}/leave", "View My Leaves")}"""
    return _base_html("Leave Request Rejected by Project Manager", rows)


def leave_pm_approved_to_employee_html(first_name: str, leave_type: str, start_date: str, end_date: str, days: int) -> str:
    lt = leave_type.replace("_", " ").title()
    rows = f"""
<p>Hi <strong>{first_name}</strong>,</p>
<p>Your leave request has been <strong>approved by your Project Manager</strong> and is now with HR for final approval.</p>
<table style="width:100%;border-collapse:collapse;margin:16px 0;font-size:13px;">
  <tr><td style="padding:8px 0;color:#777;width:140px;">Application Type</td><td style="padding:8px 0;font-weight:bold;color:#333;">{lt}</td></tr>
  <tr><td style="padding:8px 0;color:#777;border-top:1px solid #f0f0f0;">From</td><td style="padding:8px 0;color:#333;border-top:1px solid #f0f0f0;">{start_date}</td></tr>
  <tr><td style="padding:8px 0;color:#777;border-top:1px solid #f0f0f0;">To</td><td style="padding:8px 0;color:#333;border-top:1px solid #f0f0f0;">{end_date}</td></tr>
  <tr><td style="padding:8px 0;color:#777;border-top:1px solid #f0f0f0;">Days</td><td style="padding:8px 0;color:#333;border-top:1px solid #f0f0f0;">{days}</td></tr>
</table>
<p class="note">You'll be notified again once HR gives final approval.</p>
{_action_btn(f"{settings.FRONTEND_URL}/leave", "View My Leaves")}"""
    return _base_html("Leave Approved by Your Project Manager", rows)


def leave_final_decision_to_pm_html(pm_first_name: str, employee_name: str, leave_type: str, start_date: str, end_date: str, days: int, status: str, decided_by_role: str) -> str:
    lt = leave_type.replace("_", " ").title()
    color = "#16a34a" if status == "approved" else "#dc2626"
    badge = f'<span style="background:{color}15;color:{color};border:1px solid {color}40;border-radius:20px;padding:3px 12px;font-size:12px;font-weight:bold;text-transform:uppercase;">{status}</span>'
    rows = f"""
<p>Hi <strong>{pm_first_name}</strong>,</p>
<p>The leave request you approved for <strong>{employee_name}</strong> has been given final <strong>{status}</strong> by {decided_by_role}.</p>
<table style="width:100%;border-collapse:collapse;margin:16px 0;font-size:13px;">
  <tr><td style="padding:8px 0;color:#777;width:140px;">Employee</td><td style="padding:8px 0;font-weight:bold;color:#333;">{employee_name}</td></tr>
  <tr><td style="padding:8px 0;color:#777;border-top:1px solid #f0f0f0;">Application Type</td><td style="padding:8px 0;color:#333;border-top:1px solid #f0f0f0;">{lt}</td></tr>
  <tr><td style="padding:8px 0;color:#777;border-top:1px solid #f0f0f0;">From</td><td style="padding:8px 0;color:#333;border-top:1px solid #f0f0f0;">{start_date}</td></tr>
  <tr><td style="padding:8px 0;color:#777;border-top:1px solid #f0f0f0;">To</td><td style="padding:8px 0;color:#333;border-top:1px solid #f0f0f0;">{end_date}</td></tr>
  <tr><td style="padding:8px 0;color:#777;border-top:1px solid #f0f0f0;">Days</td><td style="padding:8px 0;color:#333;border-top:1px solid #f0f0f0;">{days}</td></tr>
  <tr><td style="padding:8px 0;color:#777;border-top:1px solid #f0f0f0;">Status</td><td style="padding:8px 0;border-top:1px solid #f0f0f0;">{badge}</td></tr>
</table>
{_action_btn(f"{settings.FRONTEND_URL}/pm/leaves", "View Team Leave Requests")}"""
    return _base_html(f"Leave {status.title()} — {employee_name}", rows)


def salary_slip_pdf_email_html(first_name: str, month: str, year: int, month_num: int = 0) -> str:
    slip_url = f"{settings.FRONTEND_URL}/finance?section=salary&month={month_num}&year={year}" if month_num else f"{settings.FRONTEND_URL}/finance?section=salary"
    rows = f"""
<p>Hi <strong>{first_name}</strong>,</p>
<p>Your salary slip PDF for <strong>{month} {year}</strong> has been uploaded by HR and is now available in your portal.</p>
{_action_btn(slip_url, "View Salary Slip")}
<p class="note">If you have any questions about your salary slip, please contact your HR team.</p>"""
    return _base_html(f"Salary Slip Available — {month} {year}", rows)


def new_claim_email_html(employee_name: str, claim_type: str, amount: float, claim_date: str, description: str | None) -> str:
    desc_row = f'<tr><td style="padding:8px 0;color:#777;border-top:1px solid #f0f0f0;">Description</td><td style="padding:8px 0;color:#333;border-top:1px solid #f0f0f0;">{description}</td></tr>' if description else ""
    rows = f"""
<p>A new reimbursement claim has been submitted and requires your approval.</p>
<table style="width:100%;border-collapse:collapse;margin:16px 0;font-size:13px;">
  <tr><td style="padding:8px 0;color:#777;width:140px;">Employee</td><td style="padding:8px 0;font-weight:bold;color:#333;">{employee_name}</td></tr>
  <tr><td style="padding:8px 0;color:#777;border-top:1px solid #f0f0f0;">Claim Type</td><td style="padding:8px 0;color:#333;border-top:1px solid #f0f0f0;">{claim_type.replace('_', ' ').title()}</td></tr>
  <tr><td style="padding:8px 0;color:#777;border-top:1px solid #f0f0f0;">Amount</td><td style="padding:8px 0;font-weight:bold;color:#333;border-top:1px solid #f0f0f0;">&#8377;{amount:,.2f}</td></tr>
  <tr><td style="padding:8px 0;color:#777;border-top:1px solid #f0f0f0;">Date</td><td style="padding:8px 0;color:#333;border-top:1px solid #f0f0f0;">{claim_date}</td></tr>
  {desc_row}
</table>
{_action_btn(f"{settings.FRONTEND_URL}/hr/claims", "Review Claim")}"""
    return _base_html(f"New Expense Claim — {employee_name}", rows)


def claim_status_email_html(first_name: str, claim_type: str, amount: float, new_status: str) -> str:
    labels = {
        "submitted": ("Submitted", "#6b7280"),
        "approved": ("HR Approved", "#2563eb"),
        "paid": ("Paid", "#16a34a"),
        "rejected": ("Rejected", "#dc2626"),
    }
    label, color = labels.get(new_status, (new_status.replace("_", " ").title(), "#6b7280"))
    badge = f'<span style="background:{color}15;color:{color};border:1px solid {color}40;border-radius:20px;padding:3px 12px;font-size:12px;font-weight:bold;">{label}</span>'
    rows = f"""
<p>Hi <strong>{first_name}</strong>,</p>
<p>Your reimbursement claim status has been updated.</p>
<table style="width:100%;border-collapse:collapse;margin:16px 0;font-size:13px;">
  <tr><td style="padding:8px 0;color:#777;width:140px;">Claim Type</td><td style="padding:8px 0;font-weight:bold;color:#333;">{claim_type.replace('_', ' ').title()}</td></tr>
  <tr><td style="padding:8px 0;color:#777;border-top:1px solid #f0f0f0;">Amount</td><td style="padding:8px 0;color:#333;border-top:1px solid #f0f0f0;">&#8377;{amount:,.2f}</td></tr>
  <tr><td style="padding:8px 0;color:#777;border-top:1px solid #f0f0f0;">New Status</td><td style="padding:8px 0;border-top:1px solid #f0f0f0;">{badge}</td></tr>
</table>
{_action_btn(f"{settings.FRONTEND_URL}/finance?section=claims", "View My Claims")}"""
    return _base_html("Reimbursement Claim Update", rows)


def otp_email_html(otp: str, expiry_minutes: int = 10) -> str:
    rows = f"""
<p>You have requested to register on the <strong>Artelus HRM Portal</strong>.</p>
<p>Use the OTP below to verify your email address. This code expires in <strong>{expiry_minutes} minutes</strong>.</p>
<div style="text-align:center;margin:28px 0;">
  <div style="display:inline-block;background:linear-gradient(135deg,#F47B35,#E8561E);border-radius:14px;padding:18px 40px;">
    <span style="font-size:36px;font-weight:900;letter-spacing:10px;color:#fff;font-family:'Courier New',monospace;">{otp}</span>
  </div>
</div>
<p class="note">Never share this OTP with anyone. Artelus HRM staff will never ask for your OTP.</p>
<p class="note">If you did not request this, please ignore this email.</p>"""
    return _base_html("Email Verification OTP", rows)


def plain_email_html(subject: str, body_text: str) -> str:
    """Wrap a freeform, HR-editable plain-text email body (e.g. recruitment
    pipeline correspondence, composed and edited by HR before sending) in the
    standard template — no rigid per-event layout, just the text as written."""
    import html as _html
    escaped = _html.escape(body_text)
    rows = f'<p style="white-space:pre-wrap;">{escaped}</p>'
    return _base_html(subject, rows)

