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
        )

    refs = _build_evidence_refs(logs, anomalies, incident)

    # 1. Why was this incident detected?
    if any(k in q for k in ("why", "detect", "flagged", "score", "trigger")):
        if incident and anomalies:
            top_a = max(anomalies, key=lambda a: a.anomaly_score)
            top_feats = [
                f"- **{c['label']}**: observed `{c['current_value']}` vs baseline mean `{c['baseline_mean']}` (z-score `{c['z_score']:+.2f}σ`)"
                for c in (top_a.feature_contributions or [])[:4]
            ]
            return (
                f"**Detection Basis for {incident.incident_uid}**\n\n"
                f"{top_a.explanation_summary}\n\n"
                f"**Key Statistical Deviations:**\n" + "\n".join(top_feats) + "\n\n"
                f"**Grouping Evidence:** DBSCAN clustered `{incident.log_count}` related `{incident.error_category}` logs in `{incident.primary_service}`.\n\n"
                f"**Limitations:** {top_a.confidence_limitations}",
                refs,
            )
        if anomalies:
            a = anomalies[0]
            return (
                f"**Anomaly Detection Evidence**\n\n{a.explanation_summary}\n\n**Caveat:** {a.confidence_limitations}",
                refs,
            )
        return (
            "Insufficient ML anomaly evidence found for this scope. Run the Isolation Forest analyzer on your uploaded logs first.",
            refs,
        )

    # 2. What happened before this error?
    if any(k in q for k in ("before", "preced", "prior", "leading up", "earlier")):
        if not incident:
            return (
                "Select a specific incident to inspect the 10-minute window immediately preceding its first recorded event.",
                refs,
            )
        if not preceding:
            return (
                f"No log entries exist in the 10 minutes immediately preceding {incident.incident_uid} "
                f"({incident.started_at.strftime('%Y-%m-%d %H:%M:%S')} UTC). Evidence is insufficient to reconstruct prior activity.",
                refs,
            )
        lines = [
            f"- `Log #{l.id}` `{l.timestamp.strftime('%H:%M:%S')}` **[{l.level}]** `{l.service}`: {l.message[:140]}"
            for l in preceding[-8:]
        ]
        return (
            f"**Events Preceding {incident.incident_uid}** (10-minute window prior to `{incident.started_at.strftime('%H:%M:%S')} UTC`):\n\n"
            + "\n".join(lines),
            _build_evidence_refs(preceding[-6:], anomalies, incident),
        )

    # 3. Which errors are related?
    if any(k in q for k in ("relat", "similar", "cluster", "pattern", "correlat")):
        if not logs:
            return ("No error or warning logs were found in the current context to correlate.", refs)
        tmpl_counts = Counter((l.service, l.error_category, l.message_template) for l in logs).most_common(5)
        lines = [
            f"- `{cnt}×` **[{svc}]** ({cat}): `{tmpl[:120]}`"
            for (svc, cat, tmpl), cnt in tmpl_counts
        ]
        other_lines = [
            f"- **{o.incident_uid}** ({o.severity}, {o.primary_service}): {o.error_category} — {o.log_count} events"
            for o in others[:3]
        ]
        resp = "**Related Error Patterns in Evidence:**\n\n" + "\n".join(lines)
        if other_lines:
            resp += "\n\n**Other Incidents in Workspace:**\n" + "\n".join(other_lines)
        return resp, refs

    # 4. What should I investigate next?
    if any(k in q for k in ("next", "investigat", "recommend", "fix", "mitigat", "action", "check")):
        target_svc = incident.primary_service if incident else (logs[0].service if logs else "the affected service")
        target_cat = incident.error_category if incident else (logs[0].error_category if logs else "General")
        steps_by_cat = {
            "Database": [
                f"Check active DB connections, pool saturation, and lock waits for `{target_svc}` around the incident timestamps.",
                "Verify recent connection string, timeout, or schema migration changes.",
                "Inspect database host CPU, IOPS, and slow query logs during the anomaly window.",
            ],
            "Authentication": [
                f"Inspect source IP distribution and rate-limit logs on `{target_svc}` for potential credential stuffing.",
                "Verify JWT signing keys, clock skew, and identity provider availability.",
                "Confirm whether legitimate client tokens expired simultaneously.",
            ],
            "Network/Timeout": [
                f"Check upstream/downstream dependency health and DNS resolution latency from `{target_svc}`.",
                "Inspect load balancer / reverse proxy 502/504 metrics for the same time range.",
            ],
            "Latency/Performance": [
                f"Correlate high `latency_ms` entries in `{target_svc}` with downstream RPC or DB query timings.",
                "Check container CPU throttling, garbage collection pauses, or worker thread starvation.",
            ],
        }
        checks = steps_by_cat.get(
            target_cat,
            [
                f"Review recent deployments or configuration changes for `{target_svc}` prior to the first error timestamp.",
                "Inspect full stack traces and correlate with host resource metrics (CPU/memory/disk).",
            ],
        )
        sample_ref = f"Log #{logs[0].id} ({logs[0].timestamp.strftime('%H:%M:%S')})" if logs else "available logs"
        return (
            f"**Suggested Next Investigation Steps** (based on `{target_cat}` evidence starting at {sample_ref}):\n\n"
            + "\n".join(f"{i+1}. {s}" for i, s in enumerate(checks))
            + "\n\n*Note: These are prioritized verification checks derived from log patterns—not confirmed root causes.*",
            refs,
        )

    # 5. Summarize / fallback general evidence summary
    if incident:
        hyps = incident.root_cause_hypotheses or []
        hyp_text = hyps[0]["hypothesis"] if hyps else "No automated hypothesis generated."
        lim_text = hyps[0].get("limitations", "") if hyps else ""
        sample_lines = [
            f"- `Log #{l.id}` `{l.timestamp.strftime('%H:%M:%S')}` [{l.level}] {l.message[:110]}"
            for l in logs[:4]
        ]
        return (
            f"**Incident Summary: {incident.incident_uid}**\n\n"
            f"- **Service / Category:** `{incident.primary_service}` / `{incident.error_category}`\n"
            f"- **Status & Severity:** `{incident.status}` / `{incident.severity}`\n"
            f"- **Window:** `{incident.started_at.strftime('%Y-%m-%d %H:%M:%S')}` to `{incident.ended_at.strftime('%H:%M:%S')} UTC` (`{incident.log_count}` grouped logs)\n"
            f"- **Peak Anomaly Score:** `{incident.anomaly_score:.2f} / 1.00`\n\n"
            f"**Working Hypothesis (Unconfirmed):** {hyp_text}\n"
            f"*{lim_text}*\n\n"
            f"**Sample Supporting Logs:**\n" + "\n".join(sample_lines),
            refs,
        )

    # Workspace overview if no specific incident selected
    err_cnt = sum(1 for l in logs if l.level in ("ERROR", "CRITICAL"))
    return (
        f"**Workspace Evidence Summary** (`{total_logs}` total logs inspected):\n\n"
        f"- Found `{len(others)}` incident(s) and `{len(anomalies)}` anomalous time window(s).\n"
        f"- Recent severe logs sampled: `{err_cnt}` ERROR/CRITICAL events.\n\n"
        "Ask a specific question such as *'Why was this incident detected?'*, *'What happened before this error?'*, "
        "or select an incident from the dropdown for deeper evidence-based analysis. "
        "If a question cannot be answered from your logs, I will state what evidence is missing.",
        refs,
    )


async def generate_assistant_reply(
    db: Session,
    user_id: int,
    question: str,
    incident_id: Optional[int] = None,
) -> Tuple[str, List[Dict[str, Any]], str]:
    settings = get_settings()
    ctx = _gather_evidence_context(db, user_id, incident_id)
    refs = _build_evidence_refs(ctx["related_logs"], ctx["anomalies"], ctx["incident"])

    if settings.gemini_configured and ctx["total_logs"] > 0:
        try:
            inc = ctx["incident"]
            inc_block = (
                f"Incident {inc.incident_uid}: title='{inc.title}', service={inc.primary_service}, "
                f"category={inc.error_category}, severity={inc.severity}, status={inc.status}, "
                f"window={inc.started_at.isoformat()}..{inc.ended_at.isoformat()}, "
                f"anomaly_score={inc.anomaly_score}, summary={inc.summary}"
                if inc
                else "No single incident selected; workspace-level investigation."
            )
            anom_block = "\n".join(
                f"- Anomaly #{a.id} ({a.window_start.isoformat()}): score={a.anomaly_score}, summary={a.explanation_summary}"
                for a in ctx["anomalies"][:5]
            ) or "None"
            pre_block = "\n".join(
                f"- Log #{l.id} [{l.timestamp.isoformat()}] {l.level} {l.service}: {l.message[:200]}"
                for l in ctx["preceding_logs"][:10]
            ) or "None"
            log_block = "\n".join(
                f"- Log #{l.id} [{l.timestamp.isoformat()}] {l.level} {l.service} ({l.error_category}): {l.message[:240]}"
                for l in ctx["related_logs"][:25]
            ) or "None"

            prompt = (
                "You are QYRON's autonomous SRE investigation assistant.\n"
                "STRICT RULES:\n"
                "1. Answer ONLY using the provided incident, anomaly, and log evidence.\n"
                "2. Cite exact Log IDs (e.g., Log #12) and timestamps when referencing events.\n"
                "3. Never claim speculative root causes as confirmed facts; state limitations clearly.\n"
                "4. If the provided evidence is insufficient to answer the user's question, explicitly say so.\n\n"
                f"INCIDENT CONTEXT:\n{inc_block}\n\n"
                f"ANOMALY SIGNALS:\n{anom_block}\n\n"
                f"PRECEDING LOGS (10m before incident):\n{pre_block}\n\n"
                f"RELATED LOGS:\n{log_block}\n\n"
                f"USER QUESTION: {question}"
            )

            url = (
                f"https://generativelanguage.googleapis.com/v1beta/models/"
                f"{settings.gemini_model}:generateContent"
            )
            async with httpx.AsyncClient(timeout=20.0) as client:
                resp = await client.post(
                    url,
                    headers={"x-goog-api-key": settings.gemini_api_key},
                    json={
                        "contents": [{"parts": [{"text": prompt}]}],
                        "generationConfig": {"temperature": 0.2, "maxOutputTokens": 900},
                    },
                )
                if resp.status_code == 200:
                    data = resp.json()
                    text = (
                        data.get("candidates", [{}])[0]
                        .get("content", {})
                        .get("parts", [{}])[0]
                        .get("text", "")
                        .strip()
                    )
                    if text:
                        return text, refs, f"gemini:{settings.gemini_model}"
                logger.warning("Gemini API returned status %s; falling back to local engine.", resp.status_code)
        except Exception as exc:
            logger.warning("Gemini API call failed (%s); falling back to local evidence engine.", exc)

    answer, fallback_refs = _deterministic_answer(question, ctx)
    return answer, fallback_refs, "qyron-evidence-engine"
