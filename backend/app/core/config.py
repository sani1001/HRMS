from pydantic_settings import BaseSettings
from typing import List


class Settings(BaseSettings):
    API_V1_STR: str = "/api/v1"
    SECRET_KEY: str
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7
    DATABASE_URL: str
    BACKEND_CORS_ORIGINS: List[str] = []
    DEBUG: bool = False

    ADMIN_EMAIL: str = "admin@artelus.com"
    ADMIN_USERNAME: str = "admin"
    ADMIN_PASSWORD: str = "Admin@2026"

    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_FROM: str = "noreply@artelus.com"
    SMTP_TLS: bool = True
    FRONTEND_URL: str = "http://localhost:5173"

    IT_TEAM_EMAIL: str = ""  # e.g. it-support@artelus.com

    MINIO_ENDPOINT: str = "minio:9000"
    MINIO_ACCESS_KEY: str = "hrms_minio"
    MINIO_SECRET_KEY: str = "hrms_minio_secret"
    MINIO_BUCKET: str = "hrm-uploads"
    MINIO_PUBLIC_URL: str = "http://localhost:9000"

    class Config:
        env_file = ".env"


settings = Settings()
