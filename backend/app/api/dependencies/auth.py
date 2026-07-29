from fastapi import Depends, HTTPException, Response, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.orm import Session
from datetime import datetime, timezone
from app.core.database import get_db
from app.core.security import decode_access_token, create_access_token
from app.models.user import User

bearer_scheme = HTTPBearer()

# Header the frontend watches on every response to silently keep its token
# fresh — so a session only lapses after real inactivity, not a fixed TTL
# from login. See frontend/src/utils/api.ts.
REFRESHED_TOKEN_HEADER = "X-Refreshed-Token"


def get_current_user(
    response: Response,
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    token = credentials.credentials
    user_id = decode_access_token(token)
    if not user_id:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired token")
    user = db.query(User).filter(User.id == int(user_id)).first()
    if not user or not user.is_active:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found or inactive")

    # Lazy notice-period expiry check
    if user.account_status == "notice_period":
        from app.models.resignation import Resignation
        res = db.query(Resignation).filter(
            Resignation.user_id == user.id,
            Resignation.status == "accepted",
        ).first()
        if res and res.notice_end_date and datetime.now(timezone.utc) >= res.notice_end_date:
            user.account_status = "on_hold"
            db.commit()

    if user.account_status == "on_hold":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="account_on_hold",
        )

    # Sliding session: every authenticated request re-issues the token with a
    # fresh expiry, so the session only times out after
    # ACCESS_TOKEN_EXPIRE_MINUTES of genuine inactivity rather than a fixed
    # window from login.
    response.headers[REFRESHED_TOKEN_HEADER] = create_access_token(subject=str(user.id))

    return user
