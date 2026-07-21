import smtplib
import threading
import logging
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
from app.core.config import settings

logger = logging.getLogger(__name__)

_BTN = (
    '<p style="text-align:center;margin:24px 0 8px;">'
    '<a href="{url}" style="display:inline-block;background:linear-gradient(135deg,#F47B35,#E8561E);'
    'color:#fff;text-decoration:none;padding:13px 32px;border-radius:8px;font-weight:bold;font-size:14px;">'
    '{label}</a></p>'
    '<p style="text-align:center;font-size:11px;color:#aaa;margin:0 0 8px;">'
    'Or copy: <a href="{url}" style="color:#F47B35;word-break:break-all;">{url}</a></p>'
)

def _portal_btn(path: str, label: str) -> str:
    url = f"{settings.FRONTEND_URL}{path}"
    return _BTN.format(url=url, label=label)


def send_email(to: list[str], subject: str, html_body: str) -> None:
    if not settings.SMTP_HOST or not settings.SMTP_USER:
        logger.warning("SMTP not configured — skipping email to %s", to)
        return

    def _send() -> None:
        try:
            msg = MIMEMultipart("alternative")
            msg["Subject"] = subject
            # Display "Artelus IT Support <support@artelus.com>" to the recipient
            msg["From"] = f"Artelus IT Support <{settings.SMTP_FROM}>"
            msg["To"] = ", ".join(to)
            msg.attach(MIMEText(html_body, "html"))

            with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT) as server:
                server.ehlo()
                if settings.SMTP_TLS:
                    server.starttls()
                if settings.SMTP_USER and settings.SMTP_PASSWORD:
                    server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
                # Envelope sender must be the authenticated Gmail account
                server.sendmail(settings.SMTP_USER, to, msg.as_string())
            logger.info("Email sent to %s: %s", to, subject)
        except Exception as exc:
            logger.error("Failed to send email: %s", exc)

    # SMTP handshake to Gmail alone takes ~1.5s+; this is called synchronously
    # from request handlers (leave/resignation/claim submissions etc.), so
    # send on a background thread instead of blocking the HTTP response.
    threading.Thread(target=_send, daemon=True).start()


def send_missed_punchout_alert(
    employee_name: str,
    employee_email: str,
    punch_in_time: str,
    auto_close_time: str,
    hours_worked: float,
    recipient_emails: list[str],
) -> None:
    if not recipient_emails:
        return
    subject = f"Missed Punch-Out — {employee_name}"
    body = f"""
    <div style="font-family:sans-serif;max-width:600px;margin:auto;padding:24px;background:#f9f9f9;border-radius:8px;">
      <h2 style="color:#E8561E;">&#9888; Missed Punch-Out Detected</h2>
      <p><strong>{employee_name}</strong> ({employee_email}) did not punch out from their shift.</p>
      <table style="width:100%;border-collapse:collapse;margin:16px 0;">
        <tr><td style="padding:6px 0;color:#555;">Punch In</td><td style="padding:6px 0;font-weight:bold;">{punch_in_time}</td></tr>
        <tr><td style="padding:6px 0;color:#555;">Auto-Closed At</td><td style="padding:6px 0;font-weight:bold;">{auto_close_time} (10:30 AM IST)</td></tr>
        <tr><td style="padding:6px 0;color:#555;">Hours Recorded</td><td style="padding:6px 0;font-weight:bold;">{hours_worked:.2f} hrs</td></tr>
      </table>
      <p>The attendance record has been automatically closed. Please review in the HRMS Portal.</p>
      {_portal_btn(f"/hr/attendance?search={employee_name}", "Regularise Attendance")}
      <hr style="border:none;border-top:1px solid #ddd;margin:16px 0;" />
      <p style="color:#888;font-size:12px;">ArtelusHRM Portal &#8212; automated notification</p>
    </div>
    """
    send_email(recipient_emails, subject, body)


def send_resignation_notification(employee_name: str, employee_email: str, reason: str | None, recipient_emails: list[str]) -> None:
    reason_text = reason or "No reason provided."
    subject = f"Resignation Submitted — {employee_name}"
    body = f"""
    <div style="font-family:sans-serif;max-width:600px;margin:auto;padding:24px;background:#f9f9f9;border-radius:8px;">
      <h2 style="color:#E8561E;">Resignation Notice</h2>
      <p><strong>{employee_name}</strong> ({employee_email}) has submitted their resignation.</p>
      <p><strong>Reason:</strong> {reason_text}</p>
      {_portal_btn("/hr/exit", "Review Resignation")}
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
      <p>You may withdraw your resignation before that date from the Resignation page.</p>
      {_portal_btn("/exit", "View Resignation Status")}
      <hr style="border:none;border-top:1px solid #ddd;margin:16px 0;" />
      <p style="color:#888;font-size:12px;">ArtelusHRM Portal — automated notification</p>
    </div>
    """
    send_email([employee_email], subject, body)


def send_resignation_rejected(employee_name: str, employee_email: str) -> None:
    subject = "Your Resignation Request Has Been Rejected"
    body = f"""
    <div style="font-family:sans-serif;max-width:600px;margin:auto;padding:24px;background:#f9f9f9;border-radius:8px;">
      <h2 style="color:#dc2626;">Resignation Request Rejected</h2>
      <p>Dear <strong>{employee_name}</strong>,</p>
      <p>Your resignation request has been reviewed and <strong>rejected</strong> by HR.</p>
      <p>Your account status has been restored to <strong>Active</strong>. You are expected to continue your duties as normal.</p>
      <p>If you have any questions or concerns, please reach out to your HR team directly.</p>
      {_portal_btn("/exit", "View Resignation Page")}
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
      {_portal_btn("/hr/exit", "View Exit Requests")}
      <hr style="border:none;border-top:1px solid #ddd;margin:16px 0;" />
      <p style="color:#888;font-size:12px;">ArtelusHRM Portal — automated notification</p>
    </div>
    """
    send_email([employee_email] + recipient_emails, subject, body)


_CATEGORY_META: dict[str, tuple[str, str]] = {
    "software": ("💾", "Software Install"),
    "hardware": ("🖥️", "Hardware Issue"),
    "network": ("🌐", "Network / VPN"),
    "access": ("🔑", "Access / Permissions"),
    "other": ("🛠️", "Other IT Support"),
}

_PRIORITY_META: dict[str, tuple[str, str, str]] = {
    # priority → (banner_bg, text_color, icon)
    "high":   ("#fff1f0", "#c0392b", "🔴"),
    "medium": ("#fffbe6", "#d97706", "🟡"),
    "low":    ("#f0fdf4", "#16a34a", "🟢"),
}


def send_birthday_reminder_email(employee_name: str, hr_emails: list[str], ack_token: str) -> None:
    if not hr_emails:
        return
    ack_url = f"{settings.FRONTEND_URL}/api/v1/birthday-reminders/acknowledge/{ack_token}"
    subject = f"\U0001f382 Birthday Today — {employee_name} | Place Cake Order"
    html = f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1.0">
</head>
<body style="margin:0;padding:0;background:#f0f2f5;font-family:Arial,Helvetica,sans-serif;">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#f0f2f5;padding:40px 20px;">
  <tr><td align="center">
    <table width="600" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.10);max-width:600px;">

      <!-- HEADER -->
      <tr>
        <td style="background:linear-gradient(135deg,#F47B35 0%,#E8561E 100%);padding:36px 40px;text-align:center;">
          <div style="font-size:52px;line-height:1;margin-bottom:14px;">\U0001f382</div>
          <p style="margin:0;color:rgba(255,255,255,0.80);font-size:11px;font-weight:bold;letter-spacing:3px;text-transform:uppercase;">ARTELUS HRMS PORTAL</p>
          <h1 style="margin:10px 0 6px;color:#ffffff;font-size:24px;font-weight:bold;">Happy Birthday!</h1>
          <p style="margin:0;color:rgba(255,255,255,0.88);font-size:15px;">It&rsquo;s a special day &mdash; don&rsquo;t forget the cake! \U0001f389</p>
        </td>
      </tr>

      <!-- BODY -->
      <tr>
        <td style="padding:36px 40px 28px;text-align:center;">

          <p style="margin:0 0 8px;color:#888;font-size:13px;font-weight:bold;letter-spacing:2px;text-transform:uppercase;">Today&rsquo;s Birthday</p>
          <p style="margin:0 0 28px;color:#1a1a1a;font-size:28px;font-weight:bold;">{employee_name}</p>

          <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:28px;">
            <tr>
              <td style="background:#fff8f4;border:1px solid #fde0cc;border-radius:12px;padding:20px 24px;text-align:left;">
                <p style="margin:0 0 6px;color:#E8561E;font-size:12px;font-weight:bold;letter-spacing:1px;text-transform:uppercase;">\U0001f4cb Action Required</p>
                <p style="margin:0;color:#333;font-size:14px;line-height:1.7;">
                  Please place a <strong>cake order</strong> for <strong>{employee_name}</strong> to celebrate their birthday today.<br>
                  Once you&rsquo;ve placed the order, click the button below to stop further reminders.
                </p>
              </td>
            </tr>
          </table>

          <!-- Accept button -->
          <p style="margin:0 0 8px;">
            <a href="{ack_url}"
               style="display:inline-block;background:linear-gradient(135deg,#22c55e,#16a34a);color:#fff;text-decoration:none;padding:15px 40px;border-radius:10px;font-weight:bold;font-size:15px;letter-spacing:0.3px;">
              ✅&nbsp;&nbsp;Accept &mdash; Cake Order Done!
            </a>
          </p>
          <p style="margin:0 0 24px;font-size:11px;color:#aaa;">
            Or copy this link:<br>
            <a href="{ack_url}" style="color:#F47B35;word-break:break-all;font-size:11px;">{ack_url}</a>
          </p>

          <p style="margin:0;color:#999;font-size:12px;line-height:1.6;border-top:1px solid #f0f0f0;padding-top:20px;">
            You will continue to receive this reminder every hour until the order is accepted.<br>
            Clicking <strong>Accept</strong> will stop all further reminders for today.
          </p>

        </td>
      </tr>

      <!-- FOOTER -->
      <tr>
        <td style="background:#f8f9fa;border-top:1px solid #eeeeee;padding:16px 40px;">
          <table width="100%" cellpadding="0" cellspacing="0">
            <tr>
              <td>
                <p style="margin:0;color:#aaa;font-size:11px;line-height:1.6;">
                  Automated reminder from <strong style="color:#888;">Artelus HRMS Portal</strong>.<br>
                  &copy; 2025&ndash;2026 Artelus. All rights reserved.
                </p>
              </td>
              <td align="right" style="white-space:nowrap;">
                <p style="margin:0;color:#F47B35;font-size:11px;font-weight:bold;letter-spacing:1px;">HR DEPARTMENT</p>
              </td>
            </tr>
          </table>
        </td>
      </tr>

    </table>
  </td></tr>
</table>
</body>
</html>"""
    send_email(hr_emails, subject, html)


def send_it_ticket_notification(
    ticket_number: str,
    employee_name: str,
    employee_email: str,
    category: str,
    priority: str,
    subject: str,
    description: str,
    submitted_at: str,
    it_team_email: str,
    ticket_id: int = 0,
) -> None:
    cat_emoji, cat_label = _CATEGORY_META.get(category, ("🛠️", category.title()))
    banner_bg, pri_color, pri_icon = _PRIORITY_META.get(priority, ("#f8f9fa", "#555", "⚪"))

    description_block = ""
    if description.strip():
        description_block = f"""
        <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:28px;">
          <tr>
            <td style="padding-bottom:8px;">
              <p style="margin:0;color:#888;font-size:11px;font-weight:bold;letter-spacing:2px;text-transform:uppercase;border-bottom:1px solid #eee;padding-bottom:8px;">DESCRIPTION</p>
            </td>
          </tr>
          <tr>
            <td style="background:#fafafa;border-radius:8px;padding:16px 20px;color:#333;font-size:13px;line-height:1.7;white-space:pre-wrap;">{description}</td>
          </tr>
        </table>"""

    html = f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1.0">
</head>
<body style="margin:0;padding:0;background:#f0f2f5;font-family:Arial,Helvetica,sans-serif;">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#f0f2f5;padding:40px 20px;">
  <tr><td align="center">
    <table width="600" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.10);max-width:600px;">

      <!-- ── HEADER ── -->
      <tr>
        <td style="background:linear-gradient(135deg,#F47B35 0%,#E8561E 100%);padding:32px 40px;">
          <table width="100%" cellpadding="0" cellspacing="0">
            <tr>
              <td style="vertical-align:top;">
                <p style="margin:0;color:rgba(255,255,255,0.75);font-size:10px;font-weight:bold;letter-spacing:3px;text-transform:uppercase;">ARTELUS HRMS PORTAL</p>
                <h1 style="margin:8px 0 4px;color:#ffffff;font-size:22px;font-weight:bold;letter-spacing:0.5px;">IT Support Request</h1>
                <p style="margin:0;color:rgba(255,255,255,0.80);font-size:13px;">A new support ticket has been raised and requires attention.</p>
              </td>
              <td align="right" style="vertical-align:top;padding-left:24px;">
                <div style="background:rgba(255,255,255,0.18);border-radius:12px;padding:12px 18px;text-align:center;white-space:nowrap;">
                  <p style="margin:0;color:rgba(255,255,255,0.75);font-size:9px;letter-spacing:2px;text-transform:uppercase;">TICKET NO.</p>
                  <p style="margin:6px 0 0;color:#ffffff;font-size:20px;font-weight:bold;font-family:monospace;letter-spacing:1px;">{ticket_number}</p>
                </div>
              </td>
            </tr>
          </table>
        </td>
      </tr>

      <!-- ── PRIORITY BANNER ── -->
      <tr>
        <td style="background:{banner_bg};padding:10px 40px;border-bottom:1px solid #eee;">
          <p style="margin:0;color:{pri_color};font-size:12px;font-weight:bold;letter-spacing:1px;">
            {pri_icon}&nbsp;&nbsp;PRIORITY: {priority.upper()}
          </p>
        </td>
      </tr>

      <!-- ── BODY ── -->
      <tr>
        <td style="padding:36px 40px 28px;">

          <!-- Category + Subject block -->
          <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:28px;">
            <tr>
              <td style="background:#fff8f4;border-left:4px solid #F47B35;border-radius:0 8px 8px 0;padding:16px 20px;">
                <p style="margin:0 0 6px;color:#F47B35;font-size:11px;font-weight:bold;letter-spacing:2px;text-transform:uppercase;">{cat_emoji}&nbsp; {cat_label}</p>
                <p style="margin:0;color:#1a1a1a;font-size:17px;font-weight:bold;line-height:1.4;">{subject}</p>
              </td>
            </tr>
          </table>

          <!-- Description (only if present) -->
          {description_block}

          <!-- Ticket details table -->
          <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:28px;">
            <tr>
              <td colspan="2" style="padding-bottom:10px;">
                <p style="margin:0;color:#888;font-size:11px;font-weight:bold;letter-spacing:2px;text-transform:uppercase;border-bottom:1px solid #eeeeee;padding-bottom:8px;">TICKET DETAILS</p>
              </td>
            </tr>
            <tr>
              <td style="padding:9px 0;color:#777;font-size:13px;width:150px;vertical-align:top;">Raised By</td>
              <td style="padding:9px 0;color:#1a1a1a;font-size:13px;font-weight:bold;">{employee_name}</td>
            </tr>
            <tr>
              <td style="padding:9px 0;color:#777;font-size:13px;border-top:1px solid #f5f5f5;vertical-align:top;">Employee Email</td>
              <td style="padding:9px 0;font-size:13px;border-top:1px solid #f5f5f5;"><a href="mailto:{employee_email}" style="color:#F47B35;text-decoration:none;font-weight:bold;">{employee_email}</a></td>
            </tr>
            <tr>
              <td style="padding:9px 0;color:#777;font-size:13px;border-top:1px solid #f5f5f5;vertical-align:top;">Category</td>
              <td style="padding:9px 0;color:#1a1a1a;font-size:13px;border-top:1px solid #f5f5f5;">{cat_emoji}&nbsp; {cat_label}</td>
            </tr>
            <tr>
              <td style="padding:9px 0;color:#777;font-size:13px;border-top:1px solid #f5f5f5;vertical-align:top;">Priority</td>
              <td style="padding:9px 0;font-size:13px;font-weight:bold;color:{pri_color};border-top:1px solid #f5f5f5;">{priority.upper()}</td>
            </tr>
            <tr>
              <td style="padding:9px 0;color:#777;font-size:13px;border-top:1px solid #f5f5f5;vertical-align:top;">Submitted At</td>
              <td style="padding:9px 0;color:#1a1a1a;font-size:13px;border-top:1px solid #f5f5f5;">{submitted_at}</td>
            </tr>
          </table>

          <!-- CTA Button -->
          <p style="text-align:center;margin:20px 0 8px;">
            <a href="{settings.FRONTEND_URL}/it-manager?ticket={ticket_id}" style="display:inline-block;background:linear-gradient(135deg,#F47B35,#E8561E);color:#fff;text-decoration:none;padding:13px 32px;border-radius:8px;font-weight:bold;font-size:14px;">Open IT Manager Panel</a>
          </p>
          <p style="text-align:center;font-size:11px;color:#aaa;margin:0 0 20px;">Or copy: <a href="{settings.FRONTEND_URL}/it-manager?ticket={ticket_id}" style="color:#F47B35;word-break:break-all;">{settings.FRONTEND_URL}/it-manager?ticket={ticket_id}</a></p>

        </td>
      </tr>

      <!-- ── FOOTER ── -->
      <tr>
        <td style="background:#f8f9fa;border-top:1px solid #eeeeee;padding:18px 40px;">
          <table width="100%" cellpadding="0" cellspacing="0">
            <tr>
              <td>
                <p style="margin:0;color:#aaa;font-size:11px;line-height:1.6;">
                  This is an automated notification from <strong style="color:#888;">Artelus HRMS Portal</strong>.<br>
                  &copy; 2025&ndash;2026 Artelus. All rights reserved.
                </p>
              </td>
              <td align="right" style="white-space:nowrap;">
                <p style="margin:0;color:#F47B35;font-size:11px;font-weight:bold;letter-spacing:1px;">IT DEPARTMENT</p>
              </td>
            </tr>
          </table>
        </td>
      </tr>

    </table>
  </td></tr>
</table>
</body>
</html>"""

    send_email([it_team_email], f"[{ticket_number}] New IT Ticket — {subject}", html)


def send_it_ticket_comment_notification(
    ticket_number: str,
    ticket_subject: str,
    category: str,
    commenter_name: str,
    comment_content: str,
    employee_name: str,
    employee_email: str,
    ticket_id: int = 0,
    notify_employee: bool = True,
) -> None:
    cat_emoji, cat_label = _CATEGORY_META.get(category, ("🛠️", category.title()))

    html = f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1.0">
</head>
<body style="margin:0;padding:0;background:#f0f2f5;font-family:Arial,Helvetica,sans-serif;">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#f0f2f5;padding:40px 20px;">
  <tr><td align="center">
    <table width="600" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.10);max-width:600px;">

      <!-- HEADER -->
      <tr>
        <td style="background:linear-gradient(135deg,#F47B35 0%,#E8561E 100%);padding:32px 40px;">
          <table width="100%" cellpadding="0" cellspacing="0">
            <tr>
              <td style="vertical-align:top;">
                <p style="margin:0;color:rgba(255,255,255,0.75);font-size:10px;font-weight:bold;letter-spacing:3px;text-transform:uppercase;">ARTELUS HRMS PORTAL</p>
                <h1 style="margin:8px 0 4px;color:#ffffff;font-size:22px;font-weight:bold;">Ticket Update</h1>
                <p style="margin:0;color:rgba(255,255,255,0.80);font-size:13px;">The IT team has posted an update on your support ticket.</p>
              </td>
              <td align="right" style="vertical-align:top;padding-left:24px;">
                <div style="background:rgba(255,255,255,0.18);border-radius:12px;padding:12px 18px;text-align:center;white-space:nowrap;">
                  <p style="margin:0;color:rgba(255,255,255,0.75);font-size:9px;letter-spacing:2px;text-transform:uppercase;">TICKET NO.</p>
                  <p style="margin:6px 0 0;color:#ffffff;font-size:20px;font-weight:bold;font-family:monospace;letter-spacing:1px;">{ticket_number}</p>
                </div>
              </td>
            </tr>
          </table>
        </td>
      </tr>

      <!-- BODY -->
      <tr>
        <td style="padding:36px 40px 28px;">

          <p style="margin:0 0 24px;color:#444;font-size:14px;line-height:1.6;">
            Hi <strong>{employee_name}</strong>,<br>
            <strong>{commenter_name}</strong> from the IT team has posted an update on your ticket.
          </p>

          <!-- Ticket reference -->
          <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:24px;">
            <tr>
              <td style="background:#fff8f4;border-left:4px solid #F47B35;border-radius:0 8px 8px 0;padding:14px 18px;">
                <p style="margin:0 0 4px;color:#F47B35;font-size:11px;font-weight:bold;letter-spacing:2px;text-transform:uppercase;">{cat_emoji}&nbsp; {cat_label}</p>
                <p style="margin:0;color:#1a1a1a;font-size:16px;font-weight:bold;">{ticket_subject}</p>
              </td>
            </tr>
          </table>

          <!-- IT team comment -->
          <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:28px;">
            <tr>
              <td style="padding-bottom:10px;">
                <p style="margin:0;color:#888;font-size:11px;font-weight:bold;letter-spacing:2px;text-transform:uppercase;border-bottom:1px solid #eee;padding-bottom:8px;">IT TEAM UPDATE</p>
              </td>
            </tr>
            <tr>
              <td style="background:#f4f6f9;border-radius:8px;padding:18px 20px;">
                <p style="margin:0 0 8px;color:#F47B35;font-size:12px;font-weight:bold;">{commenter_name} · IT Support</p>
                <p style="margin:0;color:#333;font-size:14px;line-height:1.7;white-space:pre-wrap;">{comment_content}</p>
              </td>
            </tr>
          </table>

          <!-- CTA Button -->
          <p style="text-align:center;margin:20px 0 8px;">
            <a href="{settings.FRONTEND_URL}/it-support?ticket={ticket_id}" style="display:inline-block;background:linear-gradient(135deg,#F47B35,#E8561E);color:#fff;text-decoration:none;padding:13px 32px;border-radius:8px;font-weight:bold;font-size:14px;">View My Ticket</a>
          </p>
          <p style="text-align:center;font-size:11px;color:#aaa;margin:0 0 20px;">Or copy: <a href="{settings.FRONTEND_URL}/it-support?ticket={ticket_id}" style="color:#F47B35;word-break:break-all;">{settings.FRONTEND_URL}/it-support?ticket={ticket_id}</a></p>

        </td>
      </tr>

      <!-- FOOTER -->
      <tr>
        <td style="background:#f8f9fa;border-top:1px solid #eeeeee;padding:18px 40px;">
          <table width="100%" cellpadding="0" cellspacing="0">
            <tr>
              <td>
                <p style="margin:0;color:#aaa;font-size:11px;line-height:1.6;">
                  Automated notification from <strong style="color:#888;">Artelus HRMS Portal</strong>.<br>
                  &copy; 2025&ndash;2026 Artelus. All rights reserved.
                </p>
              </td>
              <td align="right" style="white-space:nowrap;">
                <p style="margin:0;color:#F47B35;font-size:11px;font-weight:bold;letter-spacing:1px;">IT DEPARTMENT</p>
              </td>
            </tr>
          </table>
        </td>
      </tr>

    </table>
  </td></tr>
</table>
</body>
</html>"""

    send_email(
        [employee_email],
        f"[{ticket_number}] IT Update: {ticket_subject}",
        html,
    )
