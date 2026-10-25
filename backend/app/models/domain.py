from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    JSON,
    String,
    Text,
)
from sqlalchemy.orm import relationship
from app.core.database import Base


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String(255), unique=True, index=True, nullable=False)
    full_name = Column(String(120), nullable=False)
    hashed_password = Column(String(255), nullable=False)
    role = Column(String(50), default="engineer", nullable=False)
    sensitivity = Column(Float, default=0.10, nullable=False)
    window_minutes = Column(Integer, default=5, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    batches = relationship("LogBatch", back_populates="user", cascade="all, delete-orphan")
    incidents = relationship("Incident", back_populates="user", cascade="all, delete-orphan")


class LogBatch(Base):
    __tablename__ = "log_batches"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    filename = Column(String(255), nullable=False)
    file_format = Column(String(20), nullable=False)
    file_size_bytes = Column(Integer, nullable=False, default=0)
    total_lines = Column(Integer, nullable=False, default=0)
    parsed_count = Column(Integer, nullable=False, default=0)
    error_lines_count = Column(Integer, nullable=False, default=0)
    duplicate_count = Column(Integer, nullable=False, default=0)
    validation_warnings = Column(JSON, nullable=False, default=list)
    is_synthetic = Column(Boolean, default=False, index=True, nullable=False)
    scenario_name = Column(String(120), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    user = relationship("User", back_populates="batches")
    entries = relationship("LogEntry", back_populates="batch", cascade="all, delete-orphan")


class LogEntry(Base):
    __tablename__ = "log_entries"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    batch_id = Column(Integer, ForeignKey("log_batches.id", ondelete="CASCADE"), index=True, nullable=False)
    timestamp = Column(DateTime(timezone=True), index=True, nullable=False)
    level = Column(String(20), index=True, nullable=False)
    service = Column(String(120), index=True, nullable=False, default="application")
    error_category = Column(String(120), index=True, nullable=False, default="General")
    message = Column(Text, nullable=False)
    message_template = Column(String(512), index=True, nullable=False)
    fingerprint = Column(String(64), index=True, nullable=False)
    is_duplicate = Column(Boolean, default=False, index=True, nullable=False)
    latency_ms = Column(Float, nullable=True)
    status_code = Column(Integer, nullable=True)
    ip_address = Column(String(64), nullable=True)
    raw_line = Column(Text, nullable=False)
    ground_truth_anomaly = Column(Boolean, nullable=True)
    is_synthetic = Column(Boolean, default=False, index=True, nullable=False)

    batch = relationship("LogBatch", back_populates="entries")


class MLRun(Base):
    __tablename__ = "ml_runs"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    batch_id = Column(Integer, ForeignKey("log_batches.id", ondelete="SET NULL"), nullable=True)
    algorithm = Column(String(80), default="IsolationForest", nullable=False)
    contamination = Column(Float, nullable=False)
    window_minutes = Column(Integer, nullable=False)
    total_windows = Column(Integer, nullable=False, default=0)
    anomalous_windows = Column(Integer, nullable=False, default=0)
    feature_names = Column(JSON, nullable=False, default=list)
    baseline_stats = Column(JSON, nullable=False, default=dict)
    evaluation_metrics = Column(JSON, nullable=True)
    model_notes = Column(Text, nullable=False, default="")
    is_synthetic = Column(Boolean, default=False, index=True, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    anomalies = relationship("Anomaly", back_populates="ml_run", cascade="all, delete-orphan")


class Anomaly(Base):
    __tablename__ = "anomalies"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    ml_run_id = Column(Integer, ForeignKey("ml_runs.id", ondelete="CASCADE"), index=True, nullable=False)
    batch_id = Column(Integer, ForeignKey("log_batches.id", ondelete="SET NULL"), nullable=True)
    window_start = Column(DateTime(timezone=True), index=True, nullable=False)
    window_end = Column(DateTime(timezone=True), nullable=False)
    anomaly_score = Column(Float, nullable=False)
    raw_iforest_score = Column(Float, nullable=False)
    is_anomaly = Column(Boolean, index=True, nullable=False)
    severity = Column(String(20), index=True, nullable=False)
    feature_vector = Column(JSON, nullable=False, default=dict)
    feature_contributions = Column(JSON, nullable=False, default=list)
    explanation_summary = Column(Text, nullable=False)
    confidence_limitations = Column(Text, nullable=False)
    related_log_ids = Column(JSON, nullable=False, default=list)
    is_synthetic = Column(Boolean, default=False, index=True, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    ml_run = relationship("MLRun", back_populates="anomalies")


class Incident(Base):
    __tablename__ = "incidents"

    id = Column(Integer, primary_key=True, index=True)
    incident_uid = Column(String(32), unique=True, index=True, nullable=False)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    title = Column(String(255), nullable=False)
    status = Column(String(30), default="New", index=True, nullable=False)
    severity = Column(String(20), index=True, nullable=False)
    cluster_id = Column(Integer, nullable=True)
    primary_service = Column(String(120), nullable=False)
    error_category = Column(String(120), nullable=False)
    started_at = Column(DateTime(timezone=True), index=True, nullable=False)
    ended_at = Column(DateTime(timezone=True), nullable=False)
    log_count = Column(Integer, nullable=False, default=0)
    anomaly_score = Column(Float, nullable=False, default=0.0)
    summary = Column(Text, nullable=False)
    root_cause_hypotheses = Column(JSON, nullable=False, default=list)
    timeline_events = Column(JSON, nullable=False, default=list)
    related_log_ids = Column(JSON, nullable=False, default=list)
    related_anomaly_ids = Column(JSON, nullable=False, default=list)
    is_synthetic = Column(Boolean, default=False, index=True, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)

    user = relationship("User", back_populates="incidents")
    notes = relationship("IncidentNote", back_populates="incident", cascade="all, delete-orphan")


class IncidentNote(Base):
    __tablename__ = "incident_notes"

    id = Column(Integer, primary_key=True, index=True)
    incident_id = Column(Integer, ForeignKey("incidents.id", ondelete="CASCADE"), index=True, nullable=False)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    author_name = Column(String(120), nullable=False)
    content = Column(Text, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    incident = relationship("Incident", back_populates="notes")


class AssistantMessage(Base):
    __tablename__ = "assistant_messages"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    incident_id = Column(Integer, ForeignKey("incidents.id", ondelete="SET NULL"), nullable=True, index=True)
    role = Column(String(20), nullable=False)
    content = Column(Text, nullable=False)
    evidence_refs = Column(JSON, nullable=False, default=list)
    model_used = Column(String(80), nullable=False, default="evidence-engine")
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
