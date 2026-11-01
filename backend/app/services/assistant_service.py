from collections import Counter
from datetime import timedelta
import logging
from typing import Any, Dict, List, Optional, Tuple
import httpx
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.domain import Anomaly, Incident, LogEntry

logger = logging.getLogger("qyron.assistant")


def _gather_evidence_context(
    db: Session,
    user_id: int,
    incident_id: Optional[int],
) -> Dict[str, Any]:
    incident: Optional[Incident] = None
    if incident_id is not None:
        incident = (
            db.query(Incident)
            .filter(Incident.id == incident_id, Incident.user_id == user_id)
            .first()
        )

    if incident is not None:
        related_logs = (
            db.query(LogEntry)
            .filter(LogEntry.user_id == user_id, LogEntry.id.in_(incident.related_log_ids or [-1]))
            .order_by(LogEntry.timestamp.asc())
            .limit(40)
            .all()
        )
        pre_window_start = incident.started_at - timedelta(minutes=10)
        preceding_logs = (
            db.query(LogEntry)
            .filter(
                LogEntry.user_id == user_id,
                LogEntry.timestamp >= pre_window_start,
                LogEntry.timestamp < incident.started_at,
            )
            .order_by(LogEntry.timestamp.desc())
            .limit(12)
            .all()
        )
        preceding_logs.reverse()

        anomalies = (
            db.query(Anomaly)
            .filter(Anomaly.user_id == user_id, Anomaly.id.in_(incident.related_anomaly_ids or [-1]))
            .all()
        )
        other_incidents = (
            db.query(Incident)
            .filter(Incident.user_id == user_id, Incident.id != incident.id)
            .order_by(Incident.started_at.desc())
            .limit(5)
            .all()
        )
    else:
        related_logs = (
            db.query(LogEntry)
            .filter(LogEntry.user_id == user_id, LogEntry.level.in_(["ERROR", "CRITICAL", "WARN"]))
            .order_by(LogEntry.timestamp.desc())
            .limit(35)
            .all()
        )
        preceding_logs = []
        anomalies = (
            db.query(Anomaly)
            .filter(Anomaly.user_id == user_id, Anomaly.is_anomaly.is_(True))
            .order_by(Anomaly.window_start.desc())
            .limit(10)
            .all()
        )
        other_incidents = (
            db.query(Incident)
            .filter(Incident.user_id == user_id)
            .order_by(Incident.started_at.desc())
            .limit(8)
            .all()
        )

    total_logs = db.query(LogEntry).filter(LogEntry.user_id == user_id).count()
    return {
        "incident": incident,
        "related_logs": related_logs,
        "preceding_logs": preceding_logs,
        "anomalies": anomalies,
        "other_incidents": other_incidents,
        "total_logs": total_logs,
    }


def _build_evidence_refs(logs: List[LogEntry], anomalies: List[Anomaly], incident: Optional[Incident]) -> List[Dict[str, Any]]:
    refs: List[Dict[str, Any]] = []
    if incident:
        refs.append({"type": "incident", "id": incident.id, "label": incident.incident_uid})
    for a in anomalies[:3]:
        refs.append({"type": "anomaly", "id": a.id, "label": f"Window {a.window_start.strftime('%H:%M')} (score {a.anomaly_score:.2f})"})
    for l in logs[:6]:
        refs.append({"type": "log", "id": l.id, "label": f"Log #{l.id} [{l.level}] {l.service}"})
    return refs


def _deterministic_answer(question: str, ctx: Dict[str, Any]) -> Tuple[str, List[Dict[str, Any]]]:
    q = question.lower().strip()
    incident: Optional[Incident] = ctx["incident"]
    logs: List[LogEntry] = ctx["related_logs"]
    preceding: List[LogEntry] = ctx["preceding_logs"]
    anomalies: List[Anomaly] = ctx["anomalies"]
    others: List[Incident] = ctx["other_incidents"]
    total_logs: int = ctx["total_logs"]

    if total_logs == 0:
        return (
            "Insufficient evidence: No logs are currently loaded in your workspace. "
            "Upload a log file or load a Demo Scenario first so I can inspect real records.",
            [],
