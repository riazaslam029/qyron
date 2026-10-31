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

    if not logs:
        return {"run": None, "anomalies_detected": 0, "incidents_created": 0}

    is_synth_run = all(l.is_synthetic for l in logs)
    dataset = build_window_features(logs, window_minutes=window_minutes)
    if dataset is None:
        return {"run": None, "anomalies_detected": 0, "incidents_created": 0}

    logs_by_id = {l.id: l for l in logs}
    detection = run_isolation_forest(dataset, logs_by_id, contamination=contamination)

    ml_run = MLRun(
        user_id=user_id,
        batch_id=batch_id,
        algorithm="IsolationForest (n_estimators=200)",
        contamination=contamination,
        window_minutes=dataset.effective_window_minutes,
        total_windows=detection.total_windows,
        anomalous_windows=detection.anomalous_count,
        feature_names=FEATURE_NAMES,
        baseline_stats=detection.baseline_stats,
        evaluation_metrics=detection.evaluation_metrics,
        model_notes=detection.model_notes,
        is_synthetic=is_synth_run,
    )
    db.add(ml_run)
    db.flush()

    created_anomalies: List[Anomaly] = []
    anomalous_log_ids: set = set()

    for w in detection.window_results:
        anom = Anomaly(
            user_id=user_id,
            ml_run_id=ml_run.id,
            batch_id=batch_id,
            window_start=w["window_start"],
            window_end=w["window_end"],
            anomaly_score=w["anomaly_score"],
            raw_iforest_score=w["raw_iforest_score"],
            is_anomaly=w["is_anomaly"],
            severity=w["severity"],
            feature_vector=w["feature_vector"],
            feature_contributions=w["feature_contributions"],
            explanation_summary=w["explanation_summary"],
            confidence_limitations=w["confidence_limitations"],
            related_log_ids=w["related_log_ids"],
            is_synthetic=is_synth_run,
        )
        db.add(anom)
        db.flush()
        created_anomalies.append(anom)
        if anom.is_anomaly:
            for lid in w["related_log_ids"]:
                entry = logs_by_id.get(lid)
                if entry and (
                    entry.level in ("ERROR", "CRITICAL", "WARN")
                    or (entry.latency_ms is not None and entry.latency_ms >= 800)
                ):
                    anomalous_log_ids.add(lid)

    # Also ensure severe errors in single-window or tight bursts get clustered if anomalous windows exist
    target_logs = [logs_by_id[lid] for lid in sorted(anomalous_log_ids) if lid in logs_by_id]
    clusters = cluster_anomalous_logs(target_logs)

    incidents_created = 0
    for cluster_id, cluster_logs in clusters.items():
        if not cluster_logs:
            continue
        cluster_logs.sort(key=lambda x: x.timestamp)
        started_at = cluster_logs[0].timestamp
        ended_at = cluster_logs[-1].timestamp
        primary_service = Counter(l.service for l in cluster_logs).most_common(1)[0][0]
        primary_category = Counter(
            l.error_category for l in cluster_logs if l.error_category != "Normal/Operational"
        )
        category = primary_category.most_common(1)[0][0] if primary_category else cluster_logs[0].error_category

        cluster_log_id_set = {l.id for l in cluster_logs}
        matching_anoms = [
            a for a in created_anomalies
            if a.is_anomaly and any(lid in cluster_log_id_set for lid in a.related_log_ids)
        ]
        max_score = max((a.anomaly_score for a in matching_anoms), default=0.55)
        severity = _determine_incident_severity(cluster_logs, max_score)

        top_template = Counter(l.message_template for l in cluster_logs).most_common(1)[0][0]
        title = f"[{primary_service}] {category}: {top_template[:90]}"

        timeline = [
            {
                "timestamp": started_at.isoformat(),
                "event": f"First anomalous event observed in {primary_service}",
                "log_id": cluster_logs[0].id,
                "level": cluster_logs[0].level,
            }
        ]
        if len(cluster_logs) > 2:
            mid = cluster_logs[len(cluster_logs) // 2]
            timeline.append(
                {
                    "timestamp": mid.timestamp.isoformat(),
                    "event": f"Sustained {category} activity ({len(cluster_logs)} events clustered)",
                    "log_id": mid.id,
                    "level": mid.level,
                }
            )
        if len(cluster_logs) > 1:
            timeline.append(
                {
                    "timestamp": ended_at.isoformat(),
                    "event": f"Latest related event recorded ({cluster_logs[-1].level})",
                    "log_id": cluster_logs[-1].id,
                    "level": cluster_logs[-1].level,
                }
            )

        hypotheses = _build_hypotheses(category, primary_service, cluster_logs, matching_anoms)
        summary = (
            f"Grouped {len(cluster_logs)} related log entries in '{primary_service}' ({category}) "
            f"between {started_at.strftime('%Y-%m-%d %H:%M:%S')} and {ended_at.strftime('%H:%M:%S')} UTC. "
            f"Peak anomaly risk score: {max_score:.2f}."
        )

        incident = Incident(
            incident_uid=_generate_incident_uid(db),
            user_id=user_id,
            title=title[:250],
            status="New",
            severity=severity,
            cluster_id=cluster_id,
            primary_service=primary_service,
            error_category=category,
            started_at=started_at,
            ended_at=ended_at,
            log_count=len(cluster_logs),
            anomaly_score=round(max_score, 4),
            summary=summary,
            root_cause_hypotheses=hypotheses,
            timeline_events=timeline,
            related_log_ids=[l.id for l in cluster_logs[:150]],
            related_anomaly_ids=[a.id for a in matching_anoms],
            is_synthetic=is_synth_run,
        )
        db.add(incident)
        incidents_created += 1

    db.commit()
    db.refresh(ml_run)

    return {
        "run": ml_run,
        "anomalies_detected": detection.anomalous_count,
        "incidents_created": incidents_created,
    }
