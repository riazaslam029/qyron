from collections import Counter, defaultdict
from datetime import timezone
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.domain import Anomaly, Incident, LogEntry, User
from app.schemas.schemas import DashboardOverview, DistributionItem, IncidentOut, TimeSeriesPoint

router = APIRouter(prefix="/api/dashboard", tags=["Dashboard"])


@router.get("/overview", response_model=DashboardOverview)
def get_dashboard_overview(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    logs = (
        db.query(LogEntry)
        .filter(LogEntry.user_id == current_user.id)
        .order_by(LogEntry.timestamp.asc())
        .all()
    )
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

    total_logs = len(logs)
    error_count = sum(1 for l in logs if l.level in ("ERROR", "CRITICAL"))
    warning_count = sum(1 for l in logs if l.level == "WARN")
    detected_anomalies = len(anomalies)
    active_incidents = sum(1 for i in incidents if i.status in ("New", "Investigating"))
    synthetic_count = sum(1 for l in logs if l.is_synthetic)
    real_count = total_logs - synthetic_count

    if total_logs == 0:
        health_score = 100
        health_status = "No Data"
    else:
        error_ratio = error_count / total_logs
        penalty = min(75, int(error_ratio * 120) + active_incidents * 8 + detected_anomalies * 3)
        health_score = max(10, 100 - penalty)
        if health_score >= 82 and active_incidents == 0:
            health_status = "Healthy"
        elif health_score >= 55:
            health_status = "Degraded"
        else:
            health_status = "Critical"

    # Bucket activity over time (5-minute buckets)
    buckets = defaultdict(lambda: {"total": 0, "errors": 0, "warnings": 0, "anomalies": 0})
    for l in logs:
        ts = l.timestamp if l.timestamp.tzinfo else l.timestamp.replace(tzinfo=timezone.utc)
        minute_bucket = (ts.minute // 5) * 5
        key = ts.replace(minute=minute_bucket, second=0, microsecond=0).strftime("%m-%d %H:%M")
        buckets[key]["total"] += 1
        if l.level in ("ERROR", "CRITICAL"):
            buckets[key]["errors"] += 1
        elif l.level == "WARN":
            buckets[key]["warnings"] += 1

    for a in anomalies:
        ts = a.window_start if a.window_start.tzinfo else a.window_start.replace(tzinfo=timezone.utc)
        minute_bucket = (ts.minute // 5) * 5
        key = ts.replace(minute=minute_bucket, second=0, microsecond=0).strftime("%m-%d %H:%M")
        if key in buckets:
            buckets[key]["anomalies"] += 1

    activity_over_time = [
        TimeSeriesPoint(
            bucket=k,
            total=v["total"],
            errors=v["errors"],
            warnings=v["warnings"],
            anomalies=v["anomalies"],
        )
        for k, v in sorted(buckets.items())
    ][-24:]

    err_cats = Counter(
        l.error_category for l in logs if l.level in ("ERROR", "CRITICAL", "WARN")
    )
    error_distribution = [
        DistributionItem(name=name, count=cnt) for name, cnt in err_cats.most_common(6)
    ]

    sev_counts = Counter(l.level for l in logs)
    severity_order = ["CRITICAL", "ERROR", "WARN", "INFO", "DEBUG"]
    severity_distribution = [
        DistributionItem(name=s, count=sev_counts.get(s, 0))
        for s in severity_order
        if sev_counts.get(s, 0) > 0
    ]

    return DashboardOverview(
        total_logs=total_logs,
        error_count=error_count,
        warning_count=warning_count,
        detected_anomalies=detected_anomalies,
        active_incidents=active_incidents,
        health_score=health_score,
        health_status=health_status,
        synthetic_logs_count=synthetic_count,
        real_logs_count=real_count,
        activity_over_time=activity_over_time,
        error_distribution=error_distribution,
        severity_distribution=severity_distribution,
        recent_incidents=[IncidentOut.model_validate(i) for i in incidents[:6]],
    )
