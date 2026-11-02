import csv
import io
from typing import List, Optional
from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from app.models.domain import Anomaly, Incident, IncidentNote, LogEntry


def generate_incident_pdf(
    incident: Incident,
    logs: List[LogEntry],
    anomalies: List[Anomaly],
    notes: List[IncidentNote],
) -> bytes:
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=letter,
        leftMargin=0.65 * inch,
        rightMargin=0.65 * inch,
        topMargin=0.65 * inch,
        bottomMargin=0.65 * inch,
    )
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "QyronTitle",
        parent=styles["Heading1"],
        fontSize=18,
        textColor=colors.HexColor("#0F172A"),
        spaceAfter=8,
    )
    h2_style = ParagraphStyle(
        "QyronH2",
        parent=styles["Heading2"],
        fontSize=12,
        textColor=colors.HexColor("#1E3A8A"),
        spaceBefore=12,
        spaceAfter=6,
    )
    body = styles["BodyText"]
    body.fontSize = 9.5
    body.leading = 13

    story = [
        Paragraph(f"QYRON Incident Investigation Report — {incident.incident_uid}", title_style),
        Paragraph(
            f"<b>Title:</b> {incident.title}<br/>"
            f"<b>Status:</b> {incident.status} | <b>Severity:</b> {incident.severity} | "
            f"<b>Service:</b> {incident.primary_service} | <b>Category:</b> {incident.error_category}<br/>"
            f"<b>Time Window:</b> {incident.started_at.strftime('%Y-%m-%d %H:%M:%S')} to "
            f"{incident.ended_at.strftime('%Y-%m-%d %H:%M:%S')} UTC | "
            f"<b>Synthetic Demo:</b> {'Yes' if incident.is_synthetic else 'No'}",
            body,
        ),
        Spacer(1, 10),
        Paragraph("1. Incident Overview", h2_style),
        Paragraph(incident.summary, body),
    ]

    if anomalies:
        story.append(Paragraph("2. Anomaly Detection Findings (Isolation Forest)", h2_style))
        anom_rows = [["Window Start (UTC)", "Score", "Severity", "Explanation"]]
        for a in anomalies[:6]:
            anom_rows.append([
                a.window_start.strftime("%Y-%m-%d %H:%M"),
                f"{a.anomaly_score:.2f}",
                a.severity,
                Paragraph(a.explanation_summary[:180], body),
            ])
        t = Table(anom_rows, colWidths=[1.3 * inch, 0.65 * inch, 0.75 * inch, 4.4 * inch])
        t.setStyle(
            TableStyle([
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1E293B")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTSIZE", (0, 0), (-1, -1), 8.5),
                ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#CBD5E1")),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ])
        )
        story.append(t)

    if incident.timeline_events:
        story.append(Paragraph("3. Incident Timeline", h2_style))
        for ev in incident.timeline_events:
            story.append(
                Paragraph(
                    f"• <b>{ev.get('timestamp', '')}</b> [{ev.get('level', '')}] — {ev.get('event', '')} (Log #{ev.get('log_id', '')})",
                    body,
                )
            )

    if incident.root_cause_hypotheses:
        story.append(Paragraph("4. Evidence-Based Hypotheses & Next Steps", h2_style))
        for h in incident.root_cause_hypotheses:
            story.append(
                Paragraph(
                    f"<b>Hypothesis ({h.get('confidence', 'Low')} confidence):</b> {h.get('hypothesis', '')}",
                    body,
                )
            )
            for ev in h.get("supporting_evidence", []):
                story.append(Paragraph(f"&nbsp;&nbsp;– Evidence: {ev}", body))
            if h.get("limitations"):
                story.append(Paragraph(f"&nbsp;&nbsp;<i>Limitation: {h['limitations']}</i>", body))

    if logs:
        story.append(Paragraph("5. Supporting Log Evidence (Sample)", h2_style))
        log_rows = [["ID", "Timestamp", "Level", "Message"]]
        for l in logs[:18]:
            log_rows.append([
                str(l.id),
                l.timestamp.strftime("%H:%M:%S"),
                l.level,
                Paragraph(l.message[:150], body),
            ])
        lt = Table(log_rows, colWidths=[0.55 * inch, 0.85 * inch, 0.75 * inch, 4.95 * inch])
        lt.setStyle(
            TableStyle([
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1E293B")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTSIZE", (0, 0), (-1, -1), 8),
                ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#CBD5E1")),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ])
        )
        story.append(lt)

    if notes:
        story.append(Paragraph("6. Investigation Notes", h2_style))
        for n in notes:
            story.append(
                Paragraph(
                    f"• <b>{n.author_name}</b> ({n.created_at.strftime('%Y-%m-%d %H:%M')}): {n.content}",
                    body,
                )
            )

    doc.build(story)
    return buf.getvalue()


def generate_summary_pdf(
    total_logs: int,
    error_count: int,
    warning_count: int,
    anomaly_count: int,
    incidents: List[Incident],
) -> bytes:
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=letter, leftMargin=0.65 * inch, rightMargin=0.65 * inch)
    styles = getSampleStyleSheet()
    body = styles["BodyText"]

    story = [
        Paragraph("QYRON Autonomous System Intelligence — Executive Summary", styles["Heading1"]),
        Spacer(1, 8),
        Paragraph(
            f"<b>Total Processed Logs:</b> {total_logs:,} | "
            f"<b>Errors/Critical:</b> {error_count:,} | "
            f"<b>Warnings:</b> {warning_count:,} | "
            f"<b>Detected Anomalies:</b> {anomaly_count:,}",
            body,
        ),
        Spacer(1, 12),
        Paragraph("Active & Historical Incidents", styles["Heading2"]),
    ]

    if incidents:
        rows = [["Incident ID", "Severity", "Status", "Service", "Logs", "Title"]]
        for inc in incidents[:30]:
            rows.append([
                inc.incident_uid,
                inc.severity,
                inc.status,
                inc.primary_service,
                str(inc.log_count),
                Paragraph(inc.title[:80], body),
            ])
        t = Table(rows, colWidths=[1.1 * inch, 0.7 * inch, 0.85 * inch, 1.0 * inch, 0.55 * inch, 2.9 * inch])
        t.setStyle(
            TableStyle([
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1E293B")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTSIZE", (0, 0), (-1, -1), 8),
                ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#CBD5E1")),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ])
        )
        story.append(t)
    else:
        story.append(Paragraph("No incidents recorded in the workspace.", body))

    doc.build(story)
    return buf.getvalue()


def generate_logs_csv(logs: List[LogEntry], incident: Optional[Incident] = None) -> str:
    output = io.StringIO()
    writer = csv.writer(output)
    if incident:
        writer.writerow(["# Incident Report", incident.incident_uid, incident.title, incident.status, incident.severity])
    writer.writerow([
        "id",
        "timestamp_utc",
        "level",
        "service",
        "error_category",
        "latency_ms",
        "status_code",
        "ip_address",
        "is_duplicate",
        "is_synthetic",
        "message",
    ])
    for l in logs:
        writer.writerow([
            l.id,
            l.timestamp.isoformat(),
            l.level,
            l.service,
            l.error_category,
            l.latency_ms if l.latency_ms is not None else "",
            l.status_code if l.status_code is not None else "",
            l.ip_address or "",
            l.is_duplicate,
            l.is_synthetic,
            l.message,
        ])
    return output.getvalue()
