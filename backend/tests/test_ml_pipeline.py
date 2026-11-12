from datetime import datetime, timedelta, timezone
from types import SimpleNamespace

from app.ml.anomaly_engine import run_isolation_forest
from app.ml.clustering import cluster_anomalous_logs
from app.ml.preprocessor import FEATURE_NAMES, build_window_features


def _make_mock_logs():
    base = datetime(2026, 4, 10, 9, 0, 0, tzinfo=timezone.utc)
    logs = []
    idx = 1
    # 12 normal 5-minute windows
    for w in range(12):
        for j in range(4):
            logs.append(
                SimpleNamespace(
                    id=idx,
                    timestamp=base + timedelta(minutes=w * 5, seconds=j * 20),
                    level="INFO",
                    service="api-gateway",
                    error_category="Normal/Operational",
                    message_template="GET /api/health status=<NUM>",
                    latency_ms=30.0,
                    ground_truth_anomaly=False,
                )
            )
            idx += 1

    # 1 anomalous burst window at minute 60
    for j in range(12):
        logs.append(
            SimpleNamespace(
                id=idx,
                timestamp=base + timedelta(minutes=60, seconds=j * 5),
                level="ERROR",
                service="order-service",
                error_category="Database",
                message_template="PostgreSQL pool exhausted timeout=<NUM>ms",
                latency_ms=5000.0,
                ground_truth_anomaly=True,
            )
        )
        idx += 1
    return logs


def test_ml_preprocessing_and_isolation_forest_detection():
    logs = _make_mock_logs()
    dataset = build_window_features(logs, window_minutes=5)
    assert dataset is not None
    assert list(dataset.df_features.columns) == FEATURE_NAMES
    assert len(dataset.window_starts) == 13

    logs_by_id = {l.id: l for l in logs}
    result = run_isolation_forest(dataset, logs_by_id, contamination=0.10)
    assert result.total_windows == 13
    assert result.anomalous_count >= 1
    assert result.evaluation_metrics is not None
    assert result.evaluation_metrics["recall"] == 1.0

    # Ensure explainability payload is populated
    flagged = [w for w in result.window_results if w["is_anomaly"]]
    assert len(flagged) >= 1
    assert len(flagged[0]["feature_contributions"]) == len(FEATURE_NAMES)
    assert "Isolation Forest" in flagged[0]["explanation_summary"]
    assert "not confirmed" in flagged[0]["confidence_limitations"]


def test_dbscan_clusters_related_errors():
    logs = [l for l in _make_mock_logs() if l.level == "ERROR"]
    clusters = cluster_anomalous_logs(logs)
    assert len(clusters) == 1
    grouped = next(iter(clusters.values()))
    assert len(grouped) == 12
