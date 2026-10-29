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
