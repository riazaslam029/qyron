from functools import lru_cache
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "QYRON"
    app_version: str = "1.0.0"
    environment: str = "development"
    debug: bool = False

    database_url: str = "sqlite:///./qyron.db"

    jwt_secret_key: str = "qyron-dev-secret-change-in-production-32bytes"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 1440

    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    max_upload_size_mb: int = 10
    rate_limit_requests_per_minute: int = 180

    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.5-flash"

