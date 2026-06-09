from sqlalchemy import Column, Integer, ForeignKey, String, DateTime, JSON
from sqlalchemy.sql import func
from sqlalchemy.orm import relationship
from app.core.database import Base


class WallPost(Base):
    __tablename__ = "wall_posts"

    id = Column(Integer, primary_key=True, index=True)
    author_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    # Optional: if manager praises an employee
    target_employee_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    content = Column(String, nullable=False)
    image_url = Column(String, nullable=True)
    image_urls = Column(JSON, nullable=True)
    # "update" | "achievement" | "praise"
    post_type = Column(String, default="update", nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    author = relationship("User", foreign_keys=[author_id], back_populates="wall_posts_authored")
    target_employee = relationship("User", foreign_keys=[target_employee_id], back_populates="wall_posts_received")
