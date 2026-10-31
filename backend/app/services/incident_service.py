from collections import Counter
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
import uuid
from sqlalchemy.orm import Session

from app.ml.anomaly_engine import run_isolation_forest
from app.ml.clustering import cluster_anomalous_logs
from app.ml.preprocessor import FEATURE_NAMES, build_window_features
from app.models.domain import Anomaly, Incident, LogEntry, MLRun


def _generate_incident_uid(db: Session) -> str:
    year = datetime.now(timezone.utc).year
    suffix = uuid.uuid4().hex[:6].upper()
    return f"INC-{year}-{suffix}"


def _build_hypotheses(
    category: str,
    primary_service: str,
    logs: List[LogEntry],
    matching_anomalies: List[Anomaly],
) -> List[Dict[str, Any]]:
    sample_ids = [l.id for l in logs[:5]]
    top_templates = [t for t, _ in Counter(l.message_template for l in logs).most_common(2)]
    avg_lat = [l.latency_ms for l in logs if l.latency_ms is not None]
    lat_note = f"Mean observed latency across {len(avg_lat)} timed events: {sum(avg_lat)/len(avg_lat):.0f}ms." if avg_lat else "No explicit latency values logged."

    hypotheses_map = {
        "Database": {
            "hypothesis": f"Database connectivity or connection pool saturation affecting '{primary_service}'.",
            "confidence": "Moderate" if len(logs) >= 5 else "Low",
            "supporting_evidence": [
                f"{len(logs)} related log events categorized under Database.",
                f"Dominant pattern: {top_templates[0]}" if top_templates else "Database error keywords detected.",
                f"Associated log IDs: {sample_ids}",
            ],
            "limitations": "Logs alone cannot confirm whether the bottleneck is connection pool sizing, DB CPU/locks, or network routing without DB server metrics.",
        },
        "Authentication": {
            "hypothesis": f"Elevated authentication failures or invalid token activity targeting '{primary_service}'.",
            "confidence": "Moderate" if len(logs) >= 5 else "Low",
            "supporting_evidence": [
                f"{len(logs)} authentication failure events clustered within the incident window.",
                f"Distinct source IPs observed: {len({l.ip_address for l in logs if l.ip_address})}.",
                f"Associated log IDs: {sample_ids}",
            ],
            "limitations": "Failed login spikes may indicate credential stuffing, expired client secrets, or a misconfigured identity provider; inspect auth provider audit logs.",
        },
        "Network/Timeout": {
            "hypothesis": f"Upstream or downstream network timeout impacting '{primary_service}'.",
            "confidence": "Moderate" if len(logs) >= 4 else "Low",
            "supporting_evidence": [
                f"{len(logs)} timeout/connection-refused events clustered together.",
                lat_note,
                f"Associated log IDs: {sample_ids}",
            ],
            "limitations": "Timeout logs show the caller's symptom; root cause may reside in a downstream dependency, DNS, or load balancer.",
        },
        "Latency/Performance": {
            "hypothesis": f"Severe response-time degradation in '{primary_service}'.",
            "confidence": "Moderate" if avg_lat else "Low",
            "supporting_evidence": [
                lat_note,
                f"{len(logs)} performance-related events flagged.",
                f"Associated log IDs: {sample_ids}",
            ],
            "limitations": "Application logs do not isolate CPU contention, slow queries, or downstream throttling without distributed traces.",
        },
        "Application Exception": {
            "hypothesis": f"Recurring unhandled runtime exception in '{primary_service}'.",
            "confidence": "Moderate" if len(logs) >= 4 else "Low",
            "supporting_evidence": [
                f"{len(logs)} exception logs grouped by TF-IDF similarity.",
                f"Top template: {top_templates[0]}" if top_templates else "Repeated exception pattern.",
                f"Associated log IDs: {sample_ids}",
            ],
            "limitations": "Code-level root cause requires inspecting the full stack trace and recent deployment diff for this service.",
        },
    }

    primary = hypotheses_map.get(
        category,
        {
            "hypothesis": f"Abnormal error cluster detected in '{primary_service}' ({category}).",
            "confidence": "Low",
            "supporting_evidence": [
                f"{len(logs)} clustered events; sample log IDs: {sample_ids}.",
                lat_note,
            ],
            "limitations": "Automated clustering identifies statistical co-occurrence; manual verification of service telemetry is recommended.",
        },
    )

    if matching_anomalies:
        top_anom = max(matching_anomalies, key=lambda a: a.anomaly_score)
        primary["supporting_evidence"].append(
            f"Coincides with Isolation Forest anomaly window (score {top_anom.anomaly_score:.2f}/1.00)."
        )

    return [primary]


def _determine_incident_severity(logs: List[LogEntry], max_anom_score: float) -> str:
    crit_count = sum(1 for l in logs if l.level == "CRITICAL")
    err_count = sum(1 for l in logs if l.level == "ERROR")
    if crit_count >= 2 or (err_count >= 12 and max_anom_score >= 0.75):
        return "Critical"
    if err_count >= 6 or max_anom_score >= 0.68:
        return "High"
    if err_count >= 2 or len(logs) >= 4:
        return "Medium"
    return "Low"


def execute_ml_pipeline(
    db: Session,
    user_id: int,
    batch_id: Optional[int] = None,
    contamination: float = 0.10,
    window_minutes: int = 5,
) -> Dict[str, Any]:
    query = db.query(LogEntry).filter(LogEntry.user_id == user_id)
    if batch_id is not None:
        query = query.filter(LogEntry.batch_id == batch_id)
    logs = query.order_by(LogEntry.timestamp.asc()).all()
