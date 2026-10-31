from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.domain import Anomaly, LogEntry, MLRun, User
from app.schemas.schemas import AnomalyOut, LogEntryOut, MLAnalyzeRequest, MLAnalyzeResponse, MLRunOut
from app.services.incident_service import execute_ml_pipeline

router = APIRouter(prefix="/api/ml", tags=["Machine Learning"])


@router.post("/analyze", response_model=MLAnalyzeResponse)
def analyze_logs(
    payload: MLAnalyzeRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    contamination = payload.contamination if payload.contamination is not None else current_user.sensitivity
    window_minutes = payload.window_minutes if payload.window_minutes is not None else current_user.window_minutes

    result = execute_ml_pipeline(
        db=db,
        user_id=current_user.id,
        batch_id=payload.batch_id,
        contamination=contamination,
        window_minutes=window_minutes,
    )
    if result["run"] is None:
        raise HTTPException(
            status_code=400,
            detail="No logs available to analyze. Upload a log file or load a demo scenario first.",
        )

    return MLAnalyzeResponse(
        run=MLRunOut.model_validate(result["run"]),
        anomalies_detected=result["anomalies_detected"],
        incidents_created=result["incidents_created"],
    )


@router.get("/runs", response_model=List[MLRunOut])
def list_ml_runs(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    runs = (
        db.query(MLRun)
        .filter(MLRun.user_id == current_user.id)
        .order_by(MLRun.created_at.desc())
        .limit(25)
        .all()
    )
    return [MLRunOut.model_validate(r) for r in runs]


@router.get("/anomalies", response_model=List[AnomalyOut])
def list_anomalies(
    only_anomalies: bool = Query(default=True),
    severity: Optional[str] = Query(default=None),
    run_id: Optional[int] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    query = db.query(Anomaly).filter(Anomaly.user_id == current_user.id)
    if only_anomalies:
        query = query.filter(Anomaly.is_anomaly.is_(True))
    if severity:
        query = query.filter(Anomaly.severity == severity)
    if run_id is not None:
        query = query.filter(Anomaly.ml_run_id == run_id)

    anomalies = query.order_by(Anomaly.anomaly_score.desc(), Anomaly.window_start.desc()).limit(100).all()

    out: List[AnomalyOut] = []
    for a in anomalies:
        item = AnomalyOut.model_validate(a)
        sample_ids = (a.related_log_ids or [])[:6]
        if sample_ids:
            sample_rows = (
                db.query(LogEntry)
                .filter(LogEntry.user_id == current_user.id, LogEntry.id.in_(sample_ids))
                .order_by(LogEntry.timestamp.asc())
                .all()
            )
            item.sample_logs = [LogEntryOut.model_validate(r) for r in sample_rows]
        out.append(item)
    return out
