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
    if level == "WARN":
        return "Warning/Degradation"
    return "Normal/Operational"


def templatize_message(message: str) -> str:
    tmpl = UUID_RE.sub("<UUID>", message)
    tmpl = IP_REGEX.sub("<IP>", tmpl)
    tmpl = HEX_RE.sub("<HEX>", tmpl)
    tmpl = NUM_RE.sub("<NUM>", tmpl)
    return re.sub(r"\s+", " ", tmpl).strip()[:500]


def parse_timestamp(value: Any) -> Optional[datetime]:
    if value is None:
        return None
    if isinstance(value, (int, float)):
        try:
            # Handle ms vs seconds epoch
            ts = value / 1000.0 if value > 1e12 else float(value)
            return datetime.fromtimestamp(ts, tz=timezone.utc)
        except Exception:
            return None

    text = str(value).strip()
    if not text:
        return None

    cleaned = text.replace(",", ".")
    if cleaned.endswith("Z"):
        cleaned = cleaned[:-1] + "+00:00"

    try:
        dt = datetime.fromisoformat(cleaned)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc)
    except ValueError:
        pass

    formats = [
        "%Y-%m-%d %H:%M:%S.%f",
        "%Y-%m-%d %H:%M:%S",
        "%d/%b/%Y:%H:%M:%S %z",
        "%d/%b/%Y:%H:%M:%S",
        "%Y/%m/%d %H:%M:%S",
        "%b %d %H:%M:%S",
    ]
    for fmt in formats:
        try:
            dt = datetime.strptime(text, fmt)
            if dt.year == 1900:
                dt = dt.replace(year=datetime.now(timezone.utc).year)
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=timezone.utc)
            return dt.astimezone(timezone.utc)
        except ValueError:
            continue
    return None


def _parse_bool(val: Any) -> Optional[bool]:
    if val is None or val == "":
        return None
    if isinstance(val, bool):
        return val
    s = str(val).strip().lower()
    if s in ("1", "true", "yes", "anomaly"):
        return True
    if s in ("0", "false", "no", "normal"):
        return False
    return None


def _extract_metrics_from_text(message: str) -> Tuple[Optional[float], Optional[int], Optional[str]]:
    latency_ms = None
    lat_match = LATENCY_REGEX.search(message)
    if lat_match:
        val = float(lat_match.group(1))
        unit = (lat_match.group(2) or "ms").lower()
        latency_ms = val * 1000.0 if unit == "s" else val

    status_code = None
    st_match = STATUS_REGEX.search(message)
    if st_match:
        raw_st = st_match.group(1) or st_match.group(2)
        if raw_st:
            status_code = int(raw_st)

    ip_match = IP_REGEX.search(message)
    ip_addr = ip_match.group(1) if ip_match else None
    return latency_ms, status_code, ip_addr


def _build_row(
    ts: datetime,
    level: str,
    service: str,
    message: str,
    raw_line: str,
    seen_fingerprints: set,
    latency_ms: Optional[float] = None,
    status_code: Optional[int] = None,
    ip_address: Optional[str] = None,
    ground_truth: Optional[bool] = None,
) -> ParsedLogRow:
    msg_clean = message.strip() or raw_line.strip()
    inferred_lat, inferred_status, inferred_ip = _extract_metrics_from_text(msg_clean)
    final_latency = latency_ms if latency_ms is not None else inferred_lat
    final_status = status_code if status_code is not None else inferred_status
    final_ip = ip_address or inferred_ip

    norm_level = normalize_level(level, final_status, msg_clean)
    category = categorize_error(norm_level, msg_clean, final_status, final_latency)
    template = templatize_message(msg_clean)

    fp_input = f"{ts.isoformat()}|{norm_level}|{service}|{template}"
    fingerprint = hashlib.sha256(fp_input.encode("utf-8")).hexdigest()[:32]
    is_dup = fingerprint in seen_fingerprints
    seen_fingerprints.add(fingerprint)

    return ParsedLogRow(
        timestamp=ts,
        level=norm_level,
        service=service.strip() or "application",
        error_category=category,
        message=msg_clean[:4000],
        message_template=template,
        fingerprint=fingerprint,
        is_duplicate=is_dup,
        latency_ms=final_latency,
        status_code=final_status,
        ip_address=final_ip,
        raw_line=raw_line[:4000],
        ground_truth_anomaly=ground_truth,
    )


def _parse_record_dict(rec: Dict[str, Any], raw_line: str, seen: set, warnings: List[str], idx: int) -> Optional[ParsedLogRow]:
    lowered = {str(k).strip().lower(): v for k, v in rec.items() if k is not None}
    ts_raw = (
        lowered.get("timestamp")
        or lowered.get("time")
        or lowered.get("ts")
        or lowered.get("@timestamp")
        or lowered.get("date")
        or lowered.get("datetime")
    )
    ts = parse_timestamp(ts_raw)
    if ts is None:
        if len(warnings) < 20:
            warnings.append(f"Record {idx}: Missing or unparseable timestamp '{ts_raw}'.")
        return None

    msg = str(
        lowered.get("message")
        or lowered.get("msg")
        or lowered.get("log")
        or lowered.get("error")
        or lowered.get("event")
        or ""
    ).strip()
    if not msg:
        msg = json.dumps(rec, default=str)

    level = str(lowered.get("level") or lowered.get("severity") or lowered.get("log_level") or "")
    service = str(lowered.get("service") or lowered.get("component") or lowered.get("app") or lowered.get("logger") or "application")

    lat_val = lowered.get("latency_ms") or lowered.get("latency") or lowered.get("duration_ms")
    latency_ms = None
    if lat_val not in (None, ""):
        try:
            latency_ms = float(lat_val)
        except ValueError:
            pass

    st_val = lowered.get("status_code") or lowered.get("status")
    status_code = None
    if st_val not in (None, ""):
        try:
            status_code = int(st_val)
        except ValueError:
            pass

    ip_address = lowered.get("ip_address") or lowered.get("ip") or lowered.get("client_ip")
    gt = _parse_bool(lowered.get("is_anomaly") if "is_anomaly" in lowered else lowered.get("ground_truth"))

    return _build_row(
        ts=ts,
        level=level,
        service=service,
        message=msg,
        raw_line=raw_line,
        seen_fingerprints=seen,
        latency_ms=latency_ms,
        status_code=status_code,
        ip_address=str(ip_address) if ip_address else None,
        ground_truth=gt,
    )


def _parse_text_line(line: str, seen: set, warnings: List[str], line_no: int) -> Optional[ParsedLogRow]:
    stripped = line.strip()
    if not stripped:
        return None

    # JSON line inside .txt/.log
    if stripped.startswith("{") and stripped.endswith("}"):
        try:
            obj = json.loads(stripped)
            if isinstance(obj, dict):
                return _parse_record_dict(obj, stripped, seen, warnings, line_no)
        except json.JSONDecodeError:
            pass

    # Apache/Nginx combined log
    ap_match = APACHE_REGEX.match(stripped)
    if ap_match:
        ts = parse_timestamp(ap_match.group("ts"))
        if ts:
            status = int(ap_match.group("status"))
            lat = float(ap_match.group("latency")) if ap_match.group("latency") else None
            msg = f"{ap_match.group('method')} {ap_match.group('path')} status={status}"
            if lat is not None:
                msg += f" latency={lat}ms"
            return _build_row(
                ts=ts,
                level="",
                service="api-gateway",
                message=msg,
                raw_line=stripped,
                seen_fingerprints=seen,
                latency_ms=lat,
                status_code=status,
                ip_address=ap_match.group("ip"),
            )

    # Generic timestamped log line
    ts = None
    remainder = stripped
    for pattern in TIMESTAMP_PATTERNS:
        m = pattern.search(stripped)
        if m:
            ts = parse_timestamp(m.group("ts"))
            if ts:
                remainder = (stripped[: m.start()] + " " + stripped[m.end() :]).strip()
                break

    if ts is None:
        if len(warnings) < 20:
            warnings.append(f"Line {line_no}: Could not extract a valid timestamp.")
        return None

    level_raw = ""
    lvl_match = LEVEL_REGEX.search(remainder)
    if lvl_match:
        level_raw = lvl_match.group(1)
        remainder = (remainder[: lvl_match.start()] + " " + remainder[lvl_match.end() :]).strip()

    service = "application"
    svc_kv = SERVICE_KV_REGEX.search(remainder)
    if svc_kv:
        service = svc_kv.group(1)
    else:
        svc_br = SERVICE_BRACKET_REGEX.search(remainder)
        if svc_br:
            candidate = svc_br.group(1)
            if candidate.upper() not in LEVEL_MAP:
                service = candidate
                remainder = remainder.replace(svc_br.group(0), "", 1).strip()

    message = remainder.lstrip(":-| ").strip() or stripped
    return _build_row(
        ts=ts,
        level=level_raw,
        service=service,
        message=message,
        raw_line=stripped,
        seen_fingerprints=seen,
    )


def parse_log_content(content_bytes: bytes, file_format: str) -> ParseResult:
    try:
        text = content_bytes.decode("utf-8")
    except UnicodeDecodeError:
        text = content_bytes.decode("latin-1", errors="replace")

    result = ParseResult()
    seen_fingerprints: set = set()
    fmt = file_format.lower().lstrip(".")

    if fmt == "csv":
        reader = csv.DictReader(io.StringIO(text))
        if not reader.fieldnames:
            result.validation_warnings.append("CSV file has no header row.")
            return result
        for idx, row in enumerate(reader, start=2):
            result.total_lines += 1
            raw = ",".join(f"{k}={v}" for k, v in row.items())
            parsed = _parse_record_dict(row, raw, seen_fingerprints, result.validation_warnings, idx)
            if parsed:
                result.entries.append(parsed)
                result.parsed_count += 1
                if parsed.is_duplicate:
                    result.duplicate_count += 1
            else:
                result.error_lines_count += 1

    elif fmt in ("json", "jsonl"):
        stripped = text.strip()
        if fmt == "json" and stripped.startswith("["):
            try:
                data = json.loads(stripped)
                if not isinstance(data, list):
                    result.validation_warnings.append("JSON root must be an array of log objects.")
                    return result
                for idx, item in enumerate(data, start=1):
                    result.total_lines += 1
                    if not isinstance(item, dict):
                        result.error_lines_count += 1
                        if len(result.validation_warnings) < 20:
                            result.validation_warnings.append(f"Item {idx}: Expected JSON object.")
                        continue
                    parsed = _parse_record_dict(
                        item, json.dumps(item, default=str), seen_fingerprints, result.validation_warnings, idx
                    )
                    if parsed:
                        result.entries.append(parsed)
                        result.parsed_count += 1
                        if parsed.is_duplicate:
                            result.duplicate_count += 1
                    else:
                        result.error_lines_count += 1
            except json.JSONDecodeError as exc:
                result.validation_warnings.append(f"Invalid JSON syntax: {exc.msg} at line {exc.lineno}.")
                return result
        else:
            # JSONL or object-per-line
            for idx, line in enumerate(text.splitlines(), start=1):
                if not line.strip():
                    continue
                result.total_lines += 1
                try:
                    obj = json.loads(line)
                    if not isinstance(obj, dict):
                        raise ValueError("Not a JSON object")
                    parsed = _parse_record_dict(obj, line, seen_fingerprints, result.validation_warnings, idx)
                    if parsed:
                        result.entries.append(parsed)
                        result.parsed_count += 1
                        if parsed.is_duplicate:
                            result.duplicate_count += 1
                    else:
                        result.error_lines_count += 1
                except Exception:
                    result.error_lines_count += 1
                    if len(result.validation_warnings) < 20:
                        result.validation_warnings.append(f"Line {idx}: Malformed JSON log entry.")

    else:
        for idx, line in enumerate(text.splitlines(), start=1):
            if not line.strip():
                continue
            result.total_lines += 1
            parsed = _parse_text_line(line, seen_fingerprints, result.validation_warnings, idx)
            if parsed:
                result.entries.append(parsed)
                result.parsed_count += 1
                if parsed.is_duplicate:
                    result.duplicate_count += 1
            else:
                result.error_lines_count += 1

    if result.error_lines_count > 20:
        result.validation_warnings.append(
            f"...and {result.error_lines_count - 20} additional malformed lines were skipped."
        )

    return result
