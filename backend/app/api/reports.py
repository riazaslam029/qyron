from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import Response
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.domain import Anomaly, Incident, IncidentNote, LogEntry, User
from app.services.report_service import (
    generate_incident_pdf,
    generate_logs_csv,
    generate_summary_pdf,
)

router = APIRouter(prefix="/api/reports", tags=["Reports"])


@router.get("/incidents/{incident_id}/pdf")
def download_incident_pdf(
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

    logs = (
        db.query(LogEntry)
        .filter(LogEntry.user_id == current_user.id, LogEntry.id.in_(incident.related_log_ids or [-1]))
        .order_by(LogEntry.timestamp.asc())
        .all()
    )
    anomalies = (
        db.query(Anomaly)
        .filter(Anomaly.user_id == current_user.id, Anomaly.id.in_(incident.related_anomaly_ids or [-1]))
        .all()
    )
    notes = (
        db.query(IncidentNote)
        .filter(IncidentNote.incident_id == incident.id)
        .order_by(IncidentNote.created_at.asc())
        .all()
    )

    pdf_bytes = generate_incident_pdf(incident, logs, anomalies, notes)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{incident.incident_uid}_report.pdf"'},
    )


@router.get("/incidents/{incident_id}/csv")
def download_incident_csv(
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

    logs = (
        db.query(LogEntry)
        .filter(LogEntry.user_id == current_user.id, LogEntry.id.in_(incident.related_log_ids or [-1]))
        .order_by(LogEntry.timestamp.asc())
        .all()
    )
    csv_text = generate_logs_csv(logs, incident=incident)
    return Response(
        content=csv_text,
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{incident.incident_uid}_evidence.csv"'},
    )


@router.get("/summary/pdf")
def download_summary_pdf(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    logs = db.query(LogEntry).filter(LogEntry.user_id == current_user.id).all()
    anomalies = (
        db.query(Anomaly)
        .filter(Anomaly.user_id == current_user.id, Anomaly.is_anomaly.is_(True))
        .all()
    )
    incidents = (
        db.query(Incident)
        .filter(Incident.user_id == current_user.id)
        .order_by(Incident.started_at.desc())
        .all()
    )
    err_cnt = sum(1 for l in logs if l.level in ("ERROR", "CRITICAL"))
    warn_cnt = sum(1 for l in logs if l.level == "WARN")
    pdf_bytes = generate_summary_pdf(len(logs), err_cnt, warn_cnt, len(anomalies), incidents)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": 'attachment; filename="qyron_executive_summary.pdf"'},
    )


@router.get("/logs/csv")
def download_logs_csv(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    logs = (
        db.query(LogEntry)
        .filter(LogEntry.user_id == current_user.id)
        .order_by(LogEntry.timestamp.desc())
        .limit(5000)
        .all()
    )
    csv_text = generate_logs_csv(logs)
    return Response(
        content=csv_text,
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="qyron_logs_export.csv"'},
    )
