from fastapi import APIRouter, Depends
from fastapi.responses import HTMLResponse
from sqlalchemy.orm import Session

from app.core.database import get_db

router = APIRouter()

_SUCCESS_HTML = """<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1.0">
  <title>Cake Order Confirmed</title>
</head>
<body style="margin:0;padding:0;background:#f0f2f5;font-family:Arial,Helvetica,sans-serif;">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#f0f2f5;min-height:100vh;">
  <tr><td align="center" valign="middle" style="padding:60px 20px;">
    <table width="480" cellpadding="0" cellspacing="0"
           style="background:#fff;border-radius:20px;overflow:hidden;box-shadow:0 8px 32px rgba(0,0,0,.10);max-width:480px;">
      <tr>
        <td style="background:linear-gradient(135deg,#22c55e,#16a34a);padding:36px 40px;text-align:center;">
          <div style="font-size:56px;line-height:1;margin-bottom:12px;">&#x1F382;</div>
          <h1 style="margin:0;color:#fff;font-size:22px;font-weight:bold;">Cake Order Confirmed!</h1>
        </td>
      </tr>
      <tr>
        <td style="padding:36px 40px;text-align:center;">
          <p style="margin:0 0 16px;color:#333;font-size:15px;line-height:1.7;">
            Thank you! You&rsquo;ve acknowledged the birthday cake order.<br>
            No further reminders will be sent for today.
          </p>
          <p style="margin:0;color:#aaa;font-size:12px;">
            You can close this tab.
          </p>
        </td>
      </tr>
      <tr>
        <td style="background:#f8f9fa;border-top:1px solid #eee;padding:14px 40px;text-align:center;">
          <p style="margin:0;color:#bbb;font-size:11px;">Artelus HRMS Portal &mdash; automated birthday reminder</p>
        </td>
      </tr>
    </table>
  </td></tr>
</table>
</body>
</html>"""

_NOT_FOUND_HTML = """<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><title>Invalid Link</title></head>
<body style="font-family:Arial,sans-serif;text-align:center;padding:60px;background:#f0f2f5;">
  <div style="max-width:400px;margin:auto;background:#fff;border-radius:16px;padding:40px;box-shadow:0 4px 24px rgba(0,0,0,.08);">
    <div style="font-size:48px;">&#x26A0;&#xFE0F;</div>
    <h2 style="color:#dc2626;margin:16px 0 8px;">Invalid or Expired Link</h2>
    <p style="color:#555;">This acknowledgement link is not valid. Please use the link from the latest reminder email.</p>
  </div>
</body>
</html>"""


@router.get("/acknowledge/{token}", response_class=HTMLResponse)
def acknowledge_birthday_reminder(token: str, db: Session = Depends(get_db)):
    """Public endpoint — no auth required. Called from the Accept button in birthday reminder email."""
    from app.services.birthday_reminder_service import acknowledge_reminder

    found = acknowledge_reminder(token, db)
    if not found:
        return HTMLResponse(content=_NOT_FOUND_HTML, status_code=404)
    return HTMLResponse(content=_SUCCESS_HTML)
