from datetime import datetime
import math
import os
from typing import List, Optional
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.config import get_settings
from app.core.database import get_db
from app.models.domain import LogBatch, LogEntry, User
from app.schemas.schemas import LogBatchOut, LogEntryOut, PaginatedLogsResponse, UploadResponse
from app.services.incident_service import execute_ml_pipeline
from app.services.log_parser import parse_log_content
from app.utils.validators import validate_uploaded_file

router = APIRouter(prefix="/api/logs", tags=["Logs"])


@router.post("/upload", response_model=UploadResponse, status_code=status.HTTP_201_CREATED)
async def upload_log_file(
    file: UploadFile = File(...),
    auto_analyze: bool = Form(default=True),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    settings = get_settings()
    content = await file.read()
    fmt = validate_uploaded_file(file.filename or "", content, settings.max_upload_size_bytes)

    parsed = parse_log_content(content, fmt)
    if parsed.parsed_count == 0:
        raise HTTPException(
            status_code=422,
            detail={
                "message": "No valid log entries could be parsed from this file.",
                "warnings": parsed.validation_warnings[:10],
            },
        )

    safe_filename = os.path.basename(file.filename or f"upload.{fmt}")[:250]
    batch = LogBatch(
        user_id=current_user.id,
        filename=safe_filename,
        file_format=fmt,
        file_size_bytes=len(content),
        total_lines=parsed.total_lines,
        parsed_count=parsed.parsed_count,
        error_lines_count=parsed.error_lines_count,
        duplicate_count=parsed.duplicate_count,
        validation_warnings=parsed.validation_warnings,
        is_synthetic=False,
        scenario_name=None,
    )
    db.add(batch)
    db.flush()

    db_entries = [
        LogEntry(
            user_id=current_user.id,
            batch_id=batch.id,
            timestamp=row.timestamp,
            level=row.level,
            service=row.service,
            error_category=row.error_category,
            message=row.message,
            message_template=row.message_template,
            fingerprint=row.fingerprint,
            is_duplicate=row.is_duplicate,
            latency_ms=row.latency_ms,
            status_code=row.status_code,
            ip_address=row.ip_address,
            raw_line=row.raw_line,
            ground_truth_anomaly=row.ground_truth_anomaly,
            is_synthetic=False,
        )
        for row in parsed.entries
    ]
    db.add_all(db_entries)
    db.commit()
    db.refresh(batch)

    ml_run_id = None
    anomalies_detected = 0
    incidents_created = 0
    if auto_analyze:
        res = execute_ml_pipeline(
            db=db,
            user_id=current_user.id,
            batch_id=batch.id,
            contamination=current_user.sensitivity,
            window_minutes=current_user.window_minutes,
        )
        if res["run"] is not None:
            ml_run_id = res["run"].id
            anomalies_detected = res["anomalies_detected"]
            incidents_created = res["incidents_created"]

    return UploadResponse(
        batch=LogBatchOut.model_validate(batch),
        auto_analysis_triggered=auto_analyze and ml_run_id is not None,
        ml_run_id=ml_run_id,
        anomalies_detected=anomalies_detected,
        incidents_created=incidents_created,
    )


@router.get("/batches", response_model=List[LogBatchOut])
def list_batches(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    batches = (
        db.query(LogBatch)
        .filter(LogBatch.user_id == current_user.id)
        .order_by(LogBatch.created_at.desc())
        .all()
    )
    return [LogBatchOut.model_validate(b) for b in batches]


@router.delete("/batches/{batch_id}", status_code=status.HTTP_200_OK)
def delete_batch(
    batch_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    batch = (
        db.query(LogBatch)
        .filter(LogBatch.id == batch_id, LogBatch.user_id == current_user.id)
        .first()
    )
    if not batch:
        raise HTTPException(status_code=404, detail="Log batch not found.")
    db.delete(batch)
    db.commit()
    return {"deleted": True, "batch_id": batch_id}


@router.get("", response_model=PaginatedLogsResponse)
def list_logs(
    search: Optional[str] = Query(default=None),
    level: Optional[str] = Query(default=None),
    service: Optional[str] = Query(default=None),
    error_category: Optional[str] = Query(default=None),
    batch_id: Optional[int] = Query(default=None),
    start_date: Optional[datetime] = Query(default=None),
    end_date: Optional[datetime] = Query(default=None),
    exclude_duplicates: bool = Query(default=False),
    source: Optional[str] = Query(default=None, pattern="^(real|synthetic)$"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=5, le=200),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    query = db.query(LogEntry).filter(LogEntry.user_id == current_user.id)

    if search:
        like_term = f"%{search.strip()}%"
        query = query.filter(
            LogEntry.message.ilike(like_term)
            | LogEntry.service.ilike(like_term)
            | LogEntry.error_category.ilike(like_term)
        )
    if level:
        query = query.filter(LogEntry.level == level.upper())
    if service:
        query = query.filter(LogEntry.service == service)
    if error_category:
        query = query.filter(LogEntry.error_category == error_category)
    if batch_id is not None:
        query = query.filter(LogEntry.batch_id == batch_id)
    if start_date:
        query = query.filter(LogEntry.timestamp >= start_date)
    if end_date:
        query = query.filter(LogEntry.timestamp <= end_date)
    if exclude_duplicates:
        query = query.filter(LogEntry.is_duplicate.is_(False))
    if source == "real":
        query = query.filter(LogEntry.is_synthetic.is_(False))
    elif source == "synthetic":
        query = query.filter(LogEntry.is_synthetic.is_(True))

    total = query.count()
    total_pages = max(1, math.ceil(total / page_size))
    offset = (page - 1) * page_size
    items = (
        query.order_by(LogEntry.timestamp.desc(), LogEntry.id.desc())
        .offset(offset)
        .limit(page_size)
        .all()
    )

    services_rows = (
        db.query(LogEntry.service)
        .filter(LogEntry.user_id == current_user.id)
        .distinct()
        .all()
    )
    cats_rows = (
        db.query(LogEntry.error_category)
        .filter(LogEntry.user_id == current_user.id)
        .distinct()
        .all()
    )

    return PaginatedLogsResponse(
        items=[LogEntryOut.model_validate(i) for i in items],
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
        services=sorted([r[0] for r in services_rows if r[0]]),
        categories=sorted([r[0] for r in cats_rows if r[0]]),
    )
