from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.domain import Anomaly, Incident, IncidentNote, LogEntry, User
from app.schemas.schemas import (
    AnomalyOut,
    IncidentDetailOut,
    IncidentNoteCreate,
    IncidentNoteOut,
    IncidentOut,
    IncidentUpdate,
    LogEntryOut,
)

router = APIRouter(prefix="/api/incidents", tags=["Incidents"])


@router.get("", response_model=List[IncidentOut])
def list_incidents(
    status_filter: Optional[str] = Query(default=None, alias="status"),
    severity: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    query = db.query(Incident).filter(Incident.user_id == current_user.id)
    if status_filter:
        query = query.filter(Incident.status == status_filter)
    if severity:
        query = query.filter(Incident.severity == severity)
    if search:
        term = f"%{search.strip()}%"
        query = query.filter(
            Incident.title.ilike(term)
            | Incident.incident_uid.ilike(term)
            | Incident.primary_service.ilike(term)
        )
    incidents = query.order_by(Incident.started_at.desc(), Incident.id.desc()).all()
    return [IncidentOut.model_validate(i) for i in incidents]


@router.get("/{incident_id}", response_model=IncidentDetailOut)
def get_incident_detail(
    incident_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    incident = (
        db.query(Incident)
        .filter(Incident.id == incident_id, Incident.user_id == current_user.id)
        .first()
    )
    if not incident:
        raise HTTPException(status_code=404, detail="Incident not found.")

    notes = (
        db.query(IncidentNote)
        .filter(IncidentNote.incident_id == incident.id)
        .order_by(IncidentNote.created_at.desc())
        .all()
    )
    logs = (
        db.query(LogEntry)
        .filter(LogEntry.user_id == current_user.id, LogEntry.id.in_(incident.related_log_ids or [-1]))
        .order_by(LogEntry.timestamp.asc())
        .all()
    )
    anomalies = (
        db.query(Anomaly)
        .filter(Anomaly.user_id == current_user.id, Anomaly.id.in_(incident.related_anomaly_ids or [-1]))
        .order_by(Anomaly.anomaly_score.desc())
        .all()
    )

    detail = IncidentDetailOut.model_validate(incident)
    detail.notes = [IncidentNoteOut.model_validate(n) for n in notes]
    detail.related_logs = [LogEntryOut.model_validate(l) for l in logs]
    detail.related_anomalies = [AnomalyOut.model_validate(a) for a in anomalies]
