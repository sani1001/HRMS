from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.orm import Session
from datetime import datetime, timezone
from app.core.database import get_db
from app.core.security import decode_access_token
from app.models.user import User

bearer_scheme = HTTPBearer()


def get_current_user(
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
    return user
