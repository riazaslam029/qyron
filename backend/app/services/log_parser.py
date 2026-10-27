import csv
import hashlib
import io
import json
import re
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

LEVEL_MAP = {
    "DEBUG": "DEBUG",
    "TRACE": "DEBUG",
    "INFO": "INFO",
    "INFORMATION": "INFO",
    "NOTICE": "INFO",
    "WARN": "WARN",
    "WARNING": "WARN",
    "ERR": "ERROR",
    "ERROR": "ERROR",
    "SEVERE": "ERROR",
    "FAIL": "ERROR",
    "FAILED": "ERROR",
    "CRIT": "CRITICAL",
    "CRITICAL": "CRITICAL",
    "FATAL": "CRITICAL",
    "ALERT": "CRITICAL",
    "EMERG": "CRITICAL",
}

TIMESTAMP_PATTERNS = [
    # ISO 8601: 2026-04-12T10:15:30Z or 2026-04-12 10:15:30,123
    re.compile(r"(?P<ts>\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:[.,]\d+)?(?:Z|[+-]\d{2}:?\d{2})?)"),
    # Apache/Nginx: [12/Apr/2026:10:15:30 +0000]
    re.compile(r"\[(?P<ts>\d{2}/[A-Za-z]{3}/\d{4}:\d{2}:\d{2}:\d{2}(?: [+-]\d{4})?)\]"),
    # Syslog: Apr 12 10:15:30
    re.compile(r"^(?P<ts>[A-Z][a-z]{2}\s+\d{1,2}\s+\d{2}:\d{2}:\d{2})"),
]

LEVEL_REGEX = re.compile(
    r"\b(DEBUG|TRACE|INFO|INFORMATION|WARN|WARNING|ERR|ERROR|SEVERE|CRIT|CRITICAL|FATAL|ALERT)\b",
    re.IGNORECASE,
)
LATENCY_REGEX = re.compile(
    r"(?:latency|duration|elapsed|response_time|took)[=:\s]+(\d+(?:\.\d+)?)\s*(ms|s)?",
    re.IGNORECASE,
)
STATUS_REGEX = re.compile(r"(?:status(?:_code)?|http)[=:\s]+([1-5]\d{2})\b|\s([45]\d{2})\s")
IP_REGEX = re.compile(r"\b(\d{1,3}(?:\.\d{1,3}){3})\b")
SERVICE_BRACKET_REGEX = re.compile(r"\[([a-zA-Z0-9_.-]{2,40})\]")
SERVICE_KV_REGEX = re.compile(r"(?:service|component|logger|app)[=:\s]+([a-zA-Z0-9_.-]{2,40})", re.IGNORECASE)
APACHE_REGEX = re.compile(
    r'^(?P<ip>\d+\.\d+\.\d+\.\d+)\s+\S+\s+\S+\s+\[(?P<ts>[^\]]+)\]\s+"(?P<method>\w+)\s+(?P<path>\S+)[^"]*"\s+(?P<status>\d{3})\s+\d+(?:\s+(?P<latency>\d+(?:\.\d+)?))?'
)

UUID_RE = re.compile(r"\b[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\b")
HEX_RE = re.compile(r"\b0x[0-9a-fA-F]+\b")
NUM_RE = re.compile(r"\b\d+(?:\.\d+)?\b")


@dataclass
class ParsedLogRow:
    timestamp: datetime
    level: str
    service: str
    error_category: str
    message: str
    message_template: str
    fingerprint: str
    is_duplicate: bool
    latency_ms: Optional[float]
    status_code: Optional[int]
    ip_address: Optional[str]
    raw_line: str
    ground_truth_anomaly: Optional[bool] = None


@dataclass
class ParseResult:
    entries: List[ParsedLogRow] = field(default_factory=list)
    total_lines: int = 0
    parsed_count: int = 0
    error_lines_count: int = 0
    duplicate_count: int = 0
    validation_warnings: List[str] = field(default_factory=list)


def normalize_level(raw: Optional[str], status_code: Optional[int] = None, message: str = "") -> str:
    if raw:
        mapped = LEVEL_MAP.get(raw.strip().upper())
        if mapped:
            return mapped
    if status_code is not None:
        if status_code >= 500:
            return "ERROR"
        if status_code >= 400:
            return "WARN"
    lower = message.lower()
    if any(k in lower for k in ("fatal", "panic", "out of memory", "oomkilled", "segfault")):
        return "CRITICAL"
    if any(k in lower for k in ("exception", "traceback", "error", "failed", "refused", "timeout")):
        return "ERROR"
    if any(k in lower for k in ("warn", "slow", "retry", "deprecated", "high latency")):
        return "WARN"
    return "INFO"


def categorize_error(level: str, message: str, status_code: Optional[int] = None, latency_ms: Optional[float] = None) -> str:
    lower = message.lower()
    if any(k in lower for k in ("postgres", "mysql", "sql", "database", "db ", "deadlock", "connection pool", "prisma", "sqlalchemy", "redis")):
        return "Database"
    if any(k in lower for k in ("auth", "jwt", "token", "login", "password", "unauthorized", "forbidden", "credential", "brute", "oauth", "401", "403")):
        return "Authentication"
    if any(k in lower for k in ("timeout", "timed out", "connection refused", "econnreset", "dns", "socket", "unreachable", "502", "504")):
        return "Network/Timeout"
    if (latency_ms is not None and latency_ms >= 800) or any(k in lower for k in ("latency", "slow", "p99", "response time", "degraded")):
        return "Latency/Performance"
    if any(k in lower for k in ("nullpointer", "typeerror", "valueerror", "keyerror", "exception", "traceback", "stacktrace", "unhandled", "500")):
        return "Application Exception"
    if any(k in lower for k in ("memory", "oom", "disk", "cpu", "quota", "rate limit", "429", "exhausted")):
        return "Resource/Capacity"
    if status_code is not None and status_code >= 500:
        return "Application Exception"
    if status_code in (401, 403):
        return "Authentication"
    if level in ("ERROR", "CRITICAL"):
        return "Application Exception"
