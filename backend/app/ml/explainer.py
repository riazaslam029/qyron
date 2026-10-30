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
            z = 0.0 if abs(val - mean) < 1e-6 else (3.0 if val > mean else -3.0)

        denom = abs(median) if abs(median) > 1e-6 else (abs(mean) if abs(mean) > 1e-6 else 1.0)
        pct_change = ((val - median) / denom) * 100.0 if abs(val - median) > 1e-6 else 0.0

        # Inter-arrival dropping means bursty traffic; unique_template_ratio dropping means repetitive storm
        if feat in ("mean_interarrival_sec", "unique_template_ratio"):
            direction = "elevated" if z < -0.75 else ("depressed" if z > 0.75 else "normal")
        else:
            direction = "elevated" if z > 0.75 else ("depressed" if z < -0.75 else "normal")

        contributions.append(
            {
                "feature": feat,
                "label": FEATURE_LABELS.get(feat, feat),
                "current_value": round(float(val), 4),
                "baseline_mean": round(float(mean), 4),
                "baseline_median": round(float(median), 4),
                "z_score": round(float(z), 2),
                "pct_change": round(float(pct_change), 1),
                "direction": direction,
                "abs_z": abs(float(z)),
            }
        )

    contributions.sort(key=lambda c: c["abs_z"], reverse=True)
    for c in contributions:
        c.pop("abs_z", None)

    top_drivers = [c for c in contributions if abs(c["z_score"]) >= 0.8][:3]
    if not top_drivers:
        top_drivers = contributions[:2]

    driver_phrases = []
    for d in top_drivers:
        if d["feature"] in ("error_rate", "warn_rate"):
            driver_phrases.append(
                f"{d['label']} reached {d['current_value'] * 100:.1f}% (baseline median {d['baseline_median'] * 100:.1f}%, z={d['z_score']:+.1f}σ)"
            )
        else:
            driver_phrases.append(
                f"{d['label']} at {d['current_value']:.2f} vs baseline avg {d['baseline_mean']:.2f} (z={d['z_score']:+.1f}σ)"
            )

    if is_anomaly:
        summary = (
            f"Isolation Forest flagged this window (risk score {anomaly_score:.2f}/1.00) because "
            + "; ".join(driver_phrases)
            + "."
        )
    else:
        summary = (
            f"Window remained within normal baseline bounds (risk score {anomaly_score:.2f}/1.00). "
            + (f"Primary variation: {driver_phrases[0]}." if driver_phrases else "")
        )

    # Honest confidence & limitations
    limitations = []
    if total_windows < 15:
        limitations.append(
            f"Limited baseline sample size ({total_windows} time windows); statistical variance estimates may be noisy."
        )
    if len(window_logs) < 5:
        limitations.append("Small event volume in this window can amplify rate-based ratios.")
    limitations.append(
        "Unsupervised anomaly detection measures statistical deviation from observed logs—not confirmed outage or root cause."
    )

    return {
        "feature_contributions": contributions,
        "explanation_summary": summary,
        "confidence_limitations": " ".join(limitations),
    }
