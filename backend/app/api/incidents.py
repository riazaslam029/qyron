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
    return detail


@router.patch("/{incident_id}", response_model=IncidentOut)
def update_incident(
    incident_id: int,
    payload: IncidentUpdate,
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

    if payload.status is not None:
        incident.status = payload.status
    if payload.severity is not None:
        incident.severity = payload.severity
    if payload.title is not None:
        incident.title = payload.title.strip()

    db.commit()
    db.refresh(incident)
    return IncidentOut.model_validate(incident)


@router.post("/{incident_id}/notes", response_model=IncidentNoteOut, status_code=status.HTTP_201_CREATED)
def add_incident_note(
    incident_id: int,
    payload: IncidentNoteCreate,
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

    note = IncidentNote(
        incident_id=incident.id,
        user_id=current_user.id,
        author_name=current_user.full_name,
        content=payload.content.strip(),
    )
    db.add(note)
    db.commit()
    db.refresh(note)
    return IncidentNoteOut.model_validate(note)
