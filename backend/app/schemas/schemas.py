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

