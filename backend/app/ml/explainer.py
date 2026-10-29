from typing import Any, Dict, List
import numpy as np
from app.ml.preprocessor import FEATURE_LABELS


def compute_baseline_stats(df_features) -> Dict[str, Dict[str, float]]:
    stats: Dict[str, Dict[str, float]] = {}
    for col in df_features.columns:
        vals = df_features[col].astype(float).values
        stats[col] = {
            "mean": float(round(np.mean(vals), 4)),
            "std": float(round(np.std(vals), 4)),
            "median": float(round(np.median(vals), 4)),
            "p95": float(round(np.percentile(vals, 95), 4)),
            "max": float(round(np.max(vals), 4)),
        }
    return stats


def explain_window_anomaly(
    feature_row: Dict[str, float],
    baseline_stats: Dict[str, Dict[str, float]],
    anomaly_score: float,
    is_anomaly: bool,
    total_windows: int,
    window_logs: list,
) -> Dict[str, Any]:
    contributions: List[Dict[str, Any]] = []

    for feat, val in feature_row.items():
        b = baseline_stats[feat]
        mean = b["mean"]
        median = b["median"]
        std = b["std"]

        if std > 1e-6:
            z = (val - mean) / std
        else:
