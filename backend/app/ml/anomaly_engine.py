from dataclasses import dataclass
from typing import Any, Dict, List, Optional
import numpy as np
from sklearn.ensemble import IsolationForest
from sklearn.metrics import confusion_matrix, f1_score, precision_score, recall_score, roc_auc_score
from sklearn.preprocessing import StandardScaler

from app.ml.explainer import compute_baseline_stats, explain_window_anomaly
from app.ml.preprocessor import FEATURE_NAMES, WindowDataset


@dataclass
class AnomalyDetectionResult:
    window_results: List[Dict[str, Any]]
    baseline_stats: Dict[str, Dict[str, float]]
    evaluation_metrics: Optional[Dict[str, Any]]
    anomalous_count: int
    total_windows: int
    model_notes: str


def _score_to_severity(score: float, error_rate: float, error_count: float) -> str:
    if score >= 0.85 or (error_count >= 15 and error_rate >= 0.5):
        return "Critical"
    if score >= 0.68 or error_count >= 8:
        return "High"
    if score >= 0.45:
        return "Medium"
    return "Low"


def run_isolation_forest(
    dataset: WindowDataset,
    logs_by_id: Dict[int, Any],
    contamination: float = 0.10,
) -> AnomalyDetectionResult:
    X = dataset.df_features[FEATURE_NAMES].values.astype(float)
    n_windows = X.shape[0]
    baseline_stats = compute_baseline_stats(dataset.df_features)

    notes: List[str] = []
    if dataset.adaptation_note:
        notes.append(dataset.adaptation_note)

    if n_windows < 3:
        # Too few windows for meaningful tree isolation; fall back to rule + z-score baseline scoring
        notes.append(
            f"Dataset yielded only {n_windows} time window(s); minimum 3 needed for Isolation Forest tree partitioning. "
            "Applied threshold & severity fallback scoring."
        )
        window_results = []
        anomalous_count = 0
        for i in range(n_windows):
            row_dict = dataset.df_features.iloc[i].to_dict()
            err_rate = row_dict["error_rate"]
            err_cnt = row_dict["error_count"]
            norm_score = float(min(1.0, max(0.05, err_rate * 0.8 + (0.25 if err_cnt >= 3 else 0.0))))
            is_anom = err_cnt >= 3 or err_rate >= 0.25
            if is_anom:
                anomalous_count += 1
            sev = _score_to_severity(norm_score, err_rate, err_cnt)
            w_logs = [logs_by_id[lid] for lid in dataset.window_log_ids[i] if lid in logs_by_id]
            exp = explain_window_anomaly(
                row_dict, baseline_stats, norm_score, is_anom, n_windows, w_logs
            )
            window_results.append(
                {
                    "window_start": dataset.window_starts[i],
                    "window_end": dataset.window_ends[i],
                    "anomaly_score": round(norm_score, 4),
                    "raw_iforest_score": round(-norm_score, 4),
                    "is_anomaly": is_anom,
                    "severity": sev,
                    "feature_vector": {k: round(float(v), 4) for k, v in row_dict.items()},
                    "feature_contributions": exp["feature_contributions"],
                    "explanation_summary": exp["explanation_summary"],
                    "confidence_limitations": exp["confidence_limitations"],
                    "related_log_ids": dataset.window_log_ids[i],
                }
            )
        return AnomalyDetectionResult(
            window_results=window_results,
            baseline_stats=baseline_stats,
            evaluation_metrics=None,
            anomalous_count=anomalous_count,
            total_windows=n_windows,
            model_notes=" ".join(notes),
        )

    scaler = StandardScaler()
    X_scaled = scaler.fit_transform(X)

    safe_contamination = float(np.clip(contamination, 0.01, 0.45))
    model = IsolationForest(
        n_estimators=200,
        contamination=safe_contamination,
        random_state=42,
        n_jobs=1,
    )
    preds = model.fit_predict(X_scaled)  # -1 = anomaly, 1 = normal
    raw_scores = model.decision_function(X_scaled)  # higher = more normal, lower/negative = anomalous

    # Convert raw decision_function into [0, 1] risk score (higher = more anomalous)
    inverted = -raw_scores
    min_inv, max_inv = float(np.min(inverted)), float(np.max(inverted))
    if max_inv - min_inv > 1e-9:
        norm_scores = (inverted - min_inv) / (max_inv - min_inv)
    else:
        norm_scores = np.zeros_like(inverted)

    window_results: List[Dict[str, Any]] = []
    anomalous_count = 0

    for i in range(n_windows):
        row_dict = dataset.df_features.iloc[i].to_dict()
        is_anom = bool(preds[i] == -1)
        # Guard: if a window has zero errors, zero warnings, and normal latency, do not flag benign idle variance as high anomaly
        if is_anom and row_dict["error_count"] == 0 and row_dict["warn_count"] == 0 and row_dict["p95_latency_ms"] < 500:
            if norm_scores[i] < 0.75:
                is_anom = False

        if is_anom:
            anomalous_count += 1

        score_val = float(round(norm_scores[i], 4))
        sev = _score_to_severity(score_val, row_dict["error_rate"], row_dict["error_count"])
        w_logs = [logs_by_id[lid] for lid in dataset.window_log_ids[i] if lid in logs_by_id]
        exp = explain_window_anomaly(
            row_dict, baseline_stats, score_val, is_anom, n_windows, w_logs
        )

        window_results.append(
            {
                "window_start": dataset.window_starts[i],
                "window_end": dataset.window_ends[i],
                "anomaly_score": score_val,
                "raw_iforest_score": float(round(raw_scores[i], 5)),
                "is_anomaly": is_anom,
                "severity": sev,
                "feature_vector": {k: round(float(v), 4) for k, v in row_dict.items()},
                "feature_contributions": exp["feature_contributions"],
                "explanation_summary": exp["explanation_summary"],
                "confidence_limitations": exp["confidence_limitations"],
                "related_log_ids": dataset.window_log_ids[i],
            }
        )

    # Evaluate against ground-truth labels if available
    eval_metrics = None
    labeled_indices = [i for i, gt in enumerate(dataset.window_ground_truth) if gt is not None]
    if len(labeled_indices) >= 3:
        y_true = np.array([1 if dataset.window_ground_truth[i] else 0 for i in labeled_indices])
        y_pred = np.array([1 if window_results[i]["is_anomaly"] else 0 for i in labeled_indices])
        y_score = np.array([window_results[i]["anomaly_score"] for i in labeled_indices])

        if len(np.unique(y_true)) > 1:
            tn, fp, fn, tp = confusion_matrix(y_true, y_pred, labels=[0, 1]).ravel()
            try:
                auc = float(round(roc_auc_score(y_true, y_score), 4))
            except Exception:
                auc = None
            eval_metrics = {
                "labeled_windows": len(labeled_indices),
                "precision": float(round(precision_score(y_true, y_pred, zero_division=0), 4)),
                "recall": float(round(recall_score(y_true, y_pred, zero_division=0), 4)),
                "f1_score": float(round(f1_score(y_true, y_pred, zero_division=0), 4)),
                "roc_auc": auc,
                "confusion_matrix": {"tp": int(tp), "fp": int(fp), "tn": int(tn), "fn": int(fn)},
                "note": "Evaluated strictly against ground-truth labels present in the uploaded dataset.",
            }
    else:
        notes.append(
            "No ground-truth anomaly labels found in dataset; model accuracy is not claimed for unsupervised predictions."
        )

    return AnomalyDetectionResult(
        window_results=window_results,
        baseline_stats=baseline_stats,
        evaluation_metrics=eval_metrics,
        anomalous_count=anomalous_count,
        total_windows=n_windows,
        model_notes=" ".join(notes).strip(),
    )
