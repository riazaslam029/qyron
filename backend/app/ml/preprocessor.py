from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Dict, List, Optional, Tuple
import math
import numpy as np
import pandas as pd

FEATURE_NAMES = [
    "log_count",
    "error_count",
    "warn_count",
    "error_rate",
    "warn_rate",
    "unique_template_ratio",
    "repeat_pattern_max",
    "mean_interarrival_sec",
    "p95_latency_ms",
    "severity_entropy",
]

FEATURE_LABELS: Dict[str, str] = {
    "log_count": "Log Volume / Window",
    "error_count": "Error & Critical Count",
    "warn_count": "Warning Count",
    "error_rate": "Error Rate (%)",
    "warn_rate": "Warning Rate (%)",
    "unique_template_ratio": "Unique Template Diversity",
    "repeat_pattern_max": "Max Repeated Error Pattern",
    "mean_interarrival_sec": "Mean Inter-Arrival Time (s)",
    "p95_latency_ms": "P95 Latency (ms)",
    "severity_entropy": "Severity Distribution Entropy",
}


@dataclass
class WindowDataset:
    df_features: pd.DataFrame
    window_starts: List[datetime]
    window_ends: List[datetime]
    window_log_ids: List[List[int]]
    window_ground_truth: List[Optional[bool]]
    effective_window_minutes: int
    adaptation_note: str


def _shannon_entropy(counts: List[int]) -> float:
    total = sum(counts)
    if total == 0:
        return 0.0
    entropy = 0.0
    for c in counts:
        if c > 0:
            p = c / total
            entropy -= p * math.log2(p)
    return float(round(entropy, 4))


def build_window_features(logs: list, window_minutes: int = 5) -> Optional[WindowDataset]:
    """
    Convert ORM LogEntry objects into numerical time-window feature vectors.
    Adapts window granularity down if total span yields too few windows for Isolation Forest.
    """
    if not logs:
        return None

    rows = []
    for entry in logs:
        ts = entry.timestamp
        if ts.tzinfo is None:
            ts = ts.replace(tzinfo=timezone.utc)
        rows.append(
            {
                "id": entry.id,
                "timestamp": ts,
                "level": entry.level,
                "template": entry.message_template,
                "latency_ms": entry.latency_ms,
                "ground_truth": entry.ground_truth_anomaly,
            }
        )

    df = pd.DataFrame(rows).sort_values("timestamp").reset_index(drop=True)
    min_ts = df["timestamp"].min()
    max_ts = df["timestamp"].max()
    span_seconds = max((max_ts - min_ts).total_seconds(), 1.0)

    effective_minutes = max(1, int(window_minutes))
    adaptation_note = ""
    estimated_windows = span_seconds / (effective_minutes * 60.0)
    if estimated_windows < 6 and span_seconds >= 120:
        effective_minutes = 1
        adaptation_note = (
            f"Adjusted time window from {window_minutes}m to 1m because the dataset span "
            f"({span_seconds / 60:.1f}m) produced fewer than 6 windows."
        )

    freq = f"{effective_minutes}min"
    if span_seconds < 120:
        # Sub-minute grouping for very compact datasets
        bucket_sec = max(10, int(span_seconds / 8))
        freq = f"{bucket_sec}s"
        adaptation_note = (
            f"Used {bucket_sec}s micro-windows because total log span is {span_seconds:.0f}s."
        )

    df["bucket"] = df["timestamp"].dt.floor(freq)
    grouped = df.groupby("bucket", sort=True)

    feature_rows: List[Dict[str, float]] = []
    window_starts: List[datetime] = []
    window_ends: List[datetime] = []
    window_log_ids: List[List[int]] = []
    window_gt: List[Optional[bool]] = []

    delta = timedelta(minutes=effective_minutes) if freq.endswith("min") else timedelta(seconds=int(freq[:-1]))

    for bucket_ts, grp in grouped:
        n = len(grp)
        levels = grp["level"].value_counts().to_dict()
        err_cnt = int(levels.get("ERROR", 0) + levels.get("CRITICAL", 0))
