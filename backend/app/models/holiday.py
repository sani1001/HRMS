from sqlalchemy import Column, Integer, String, Boolean, DateTime
from sqlalchemy.sql import func
from app.core.database import Base


class Holiday(Base):
    __tablename__ = "holidays"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    date = Column(String, nullable=False)       # YYYY-MM-DD
    type = Column(String, nullable=False, default="National Holiday")
    year = Column(Integer, nullable=False, index=True)
    # HR can mark any holiday as a floating holiday — employees may avail up to 2 per year
    is_floating = Column(Boolean, nullable=False, default=False, server_default="false")
    # 'bangalore' | 'kolkata' | NULL. NULL means the holiday predates the
    # per-office calendars and is shown to every employee regardless of
    # work_location — new holidays are always created with an explicit office.
    location = Column(String, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
