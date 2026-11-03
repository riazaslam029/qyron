from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.config import get_settings
from app.core.database import engine, get_db
from app.models.domain import User
from app.schemas.schemas import SettingsOut, SettingsUpdate

router = APIRouter(prefix="/api/settings", tags=["Settings"])


@router.get("", response_model=SettingsOut)
def get_settings_view(current_user: User = Depends(get_current_user)):
    settings = get_settings()
    return SettingsOut(
        sensitivity=current_user.sensitivity,
        window_minutes=current_user.window_minutes,
        gemini_configured=settings.gemini_configured,
        gemini_model=settings.gemini_model,
        max_upload_size_mb=settings.max_upload_size_mb,
        database_dialect=engine.dialect.name,
    )


@router.patch("", response_model=SettingsOut)
def update_settings_view(
    payload: SettingsUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if payload.sensitivity is not None:
        current_user.sensitivity = payload.sensitivity
    if payload.window_minutes is not None:
        current_user.window_minutes = payload.window_minutes
    if payload.full_name is not None:
        current_user.full_name = payload.full_name.strip()

    db.commit()
    db.refresh(current_user)
    settings = get_settings()
    return SettingsOut(
        sensitivity=current_user.sensitivity,
        window_minutes=current_user.window_minutes,
        gemini_configured=settings.gemini_configured,
        gemini_model=settings.gemini_model,
        max_upload_size_mb=settings.max_upload_size_mb,
        database_dialect=engine.dialect.name,
    )
