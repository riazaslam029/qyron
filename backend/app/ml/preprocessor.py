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
        warn_cnt = int(levels.get("WARN", 0))
        info_cnt = int(levels.get("INFO", 0) + levels.get("DEBUG", 0))

        tmpl_counts = grp["template"].value_counts()
        unique_templates = len(tmpl_counts)
        repeat_max = int(tmpl_counts.max()) if not tmpl_counts.empty else 0

        diffs = grp["timestamp"].diff().dt.total_seconds().dropna()
        mean_interarrival = float(diffs.mean()) if not diffs.empty else float(delta.total_seconds())

        latencies = grp["latency_ms"].dropna().astype(float)
        p95_lat = float(np.percentile(latencies, 95)) if not latencies.empty else 0.0

        entropy = _shannon_entropy([info_cnt, warn_cnt, err_cnt])

        feature_rows.append(
            {
                "log_count": float(n),
                "error_count": float(err_cnt),
                "warn_count": float(warn_cnt),
                "error_rate": float(round(err_cnt / max(n, 1), 4)),
                "warn_rate": float(round(warn_cnt / max(n, 1), 4)),
                "unique_template_ratio": float(round(unique_templates / max(n, 1), 4)),
                "repeat_pattern_max": float(repeat_max),
                "mean_interarrival_sec": float(round(mean_interarrival, 3)),
                "p95_latency_ms": float(round(p95_lat, 2)),
                "severity_entropy": entropy,
            }
        )
        ws = bucket_ts.to_pydatetime()
        if ws.tzinfo is None:
            ws = ws.replace(tzinfo=timezone.utc)
        window_starts.append(ws)
        window_ends.append(ws + delta)
        window_log_ids.append([int(x) for x in grp["id"].tolist()])

        gt_vals = grp["ground_truth"].dropna()
        if gt_vals.empty:
            window_gt.append(None)
        else:
            window_gt.append(bool(gt_vals.astype(bool).any()))

    df_features = pd.DataFrame(feature_rows, columns=FEATURE_NAMES).fillna(0.0)
    return WindowDataset(
        df_features=df_features,
        window_starts=window_starts,
        window_ends=window_ends,
        window_log_ids=window_log_ids,
        window_ground_truth=window_gt,
        effective_window_minutes=effective_minutes,
        adaptation_note=adaptation_note,
    )
