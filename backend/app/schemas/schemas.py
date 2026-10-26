from datetime import datetime
from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, ConfigDict, EmailStr, Field


# --- Auth ---
class UserCreate(BaseModel):
    email: EmailStr
    full_name: str = Field(..., min_length=2, max_length=120)
    password: str = Field(..., min_length=8, max_length=128)


class UserLogin(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=1)


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: EmailStr
    full_name: str
    role: str
    sensitivity: float
    window_minutes: int
    created_at: datetime


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


# --- Logs & Batches ---
class LogBatchOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    filename: str
    file_format: str
    file_size_bytes: int
    total_lines: int
    parsed_count: int
    error_lines_count: int
    duplicate_count: int
    validation_warnings: List[str]
    is_synthetic: bool
    scenario_name: Optional[str] = None
    created_at: datetime


class LogEntryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    batch_id: int
    timestamp: datetime
    level: str
    service: str
    error_category: str
    message: str
    message_template: str
    is_duplicate: bool
    latency_ms: Optional[float] = None
    status_code: Optional[int] = None
    ip_address: Optional[str] = None
    raw_line: str
    ground_truth_anomaly: Optional[bool] = None
    is_synthetic: bool


class PaginatedLogsResponse(BaseModel):
    items: List[LogEntryOut]
    total: int
    page: int
    page_size: int
    total_pages: int
    services: List[str]
    categories: List[str]


class UploadResponse(BaseModel):
    batch: LogBatchOut
    auto_analysis_triggered: bool
    ml_run_id: Optional[int] = None
    anomalies_detected: int = 0
    incidents_created: int = 0


# --- ML & Anomalies ---
class MLAnalyzeRequest(BaseModel):
    batch_id: Optional[int] = None
    contamination: Optional[float] = Field(default=None, ge=0.01, le=0.45)
    window_minutes: Optional[int] = Field(default=None, ge=1, le=60)


class FeatureContribution(BaseModel):
    feature: str
    label: str
    current_value: float
    baseline_mean: float
    baseline_median: float
    z_score: float
    pct_change: float
    direction: Literal["elevated", "depressed", "normal"]


class AnomalyOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    ml_run_id: int
    batch_id: Optional[int] = None
    window_start: datetime
    window_end: datetime
    anomaly_score: float
    raw_iforest_score: float
    is_anomaly: bool
    severity: str
    feature_vector: Dict[str, float]
    feature_contributions: List[Dict[str, Any]]
    explanation_summary: str
    confidence_limitations: str
    related_log_ids: List[int]
    is_synthetic: bool
    created_at: datetime
    sample_logs: List[LogEntryOut] = []


class MLRunOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    batch_id: Optional[int] = None
    algorithm: str
    contamination: float
    window_minutes: int
    total_windows: int
    anomalous_windows: int
    feature_names: List[str]
    baseline_stats: Dict[str, Any]
    evaluation_metrics: Optional[Dict[str, Any]] = None
    model_notes: str
    is_synthetic: bool
    created_at: datetime


class MLAnalyzeResponse(BaseModel):
    run: MLRunOut
    anomalies_detected: int
    incidents_created: int


# --- Incidents ---
class IncidentNoteCreate(BaseModel):
    content: str = Field(..., min_length=2, max_length=2000)


class IncidentNoteOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    incident_id: int
    author_name: str
    content: str
    created_at: datetime


class IncidentUpdate(BaseModel):
    status: Optional[Literal["New", "Investigating", "Resolved", "False Positive"]] = None
    severity: Optional[Literal["Low", "Medium", "High", "Critical"]] = None
    title: Optional[str] = Field(default=None, min_length=3, max_length=255)


class IncidentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    incident_uid: str
    title: str
    status: str
    severity: str
    cluster_id: Optional[int] = None
    primary_service: str
    error_category: str
    started_at: datetime
    ended_at: datetime
    log_count: int
    anomaly_score: float
    summary: str
    root_cause_hypotheses: List[Dict[str, Any]]
    timeline_events: List[Dict[str, Any]]
    related_log_ids: List[int]
    related_anomaly_ids: List[int]
    is_synthetic: bool
    created_at: datetime
    updated_at: datetime


class IncidentDetailOut(IncidentOut):
    notes: List[IncidentNoteOut] = []
    related_logs: List[LogEntryOut] = []
    related_anomalies: List[AnomalyOut] = []


# --- Dashboard ---
class TimeSeriesPoint(BaseModel):
    bucket: str
    total: int
    errors: int
    warnings: int
    anomalies: int


class DistributionItem(BaseModel):
    name: str
    count: int


class DashboardOverview(BaseModel):
    total_logs: int
    error_count: int
    warning_count: int
    detected_anomalies: int
    active_incidents: int
    health_score: int
    health_status: Literal["Healthy", "Degraded", "Critical", "No Data"]
    synthetic_logs_count: int
    real_logs_count: int
    activity_over_time: List[TimeSeriesPoint]
    error_distribution: List[DistributionItem]
    severity_distribution: List[DistributionItem]
    recent_incidents: List[IncidentOut]


# --- Assistant ---
class AssistantQueryRequest(BaseModel):
    question: str = Field(..., min_length=2, max_length=2000)
    incident_id: Optional[int] = None


class AssistantMessageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    incident_id: Optional[int] = None
    role: str
    content: str
    evidence_refs: List[Dict[str, Any]]
    model_used: str
    created_at: datetime


# --- Demo & Settings ---
class DemoLoadRequest(BaseModel):
    scenario: Literal[
        "all",
        "normal",
        "db_errors",
        "auth_failures",
        "api_latency",
        "app_exceptions",
    ] = "all"


class SettingsOut(BaseModel):
    sensitivity: float
    window_minutes: int
    gemini_configured: bool
    gemini_model: str
    max_upload_size_mb: int
    database_dialect: str


class SettingsUpdate(BaseModel):
    sensitivity: Optional[float] = Field(default=None, ge=0.01, le=0.45)
    window_minutes: Optional[int] = Field(default=None, ge=1, le=60)
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=120)
