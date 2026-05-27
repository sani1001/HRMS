from sqlalchemy import Column, Integer, String, Text, DateTime, ForeignKey, Table
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from app.core.database import Base

team_members_table = Table(
    "pm_team_members",
    Base.metadata,
    Column("team_id", Integer, ForeignKey("pm_teams.id", ondelete="CASCADE"), primary_key=True),
    Column("user_id", Integer, ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
)


class PMTeam(Base):
    __tablename__ = "pm_teams"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    description = Column(Text, nullable=True)
    team_lead_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    team_lead = relationship("User", foreign_keys=[team_lead_id])
    members = relationship("User", secondary=team_members_table)
