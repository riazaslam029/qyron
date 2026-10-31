from collections import defaultdict
from datetime import timezone
from typing import Dict, List
import numpy as np
from sklearn.cluster import DBSCAN
from sklearn.feature_extraction.text import TfidfVectorizer


def cluster_anomalous_logs(logs: list) -> Dict[int, list]:
    """
    Group related anomalous logs using TF-IDF message similarity + temporal proximity via DBSCAN.
    Returns mapping of cluster_id -> list of LogEntry objects.
    """
    if not logs:
        return {}

    if len(logs) == 1:
        return {0: logs}

    texts = [f"{log.service} {log.error_category} {log.message_template}" for log in logs]
    vectorizer = TfidfVectorizer(max_features=250, stop_words="english", ngram_range=(1, 2))
    try:
        tfidf_matrix = vectorizer.fit_transform(texts).toarray()
    except ValueError:
        # Fallback when vocabulary is empty
        return {0: logs}

    # Add scaled normalized timestamp feature so temporally distant unrelated bursts separate cleanly
    timestamps = []
    for log in logs:
        ts = log.timestamp
        if ts.tzinfo is None:
            ts = ts.replace(tzinfo=timezone.utc)
        timestamps.append(ts.timestamp())

    ts_arr = np.array(timestamps, dtype=float)
    ts_span = max(float(np.max(ts_arr) - np.min(ts_arr)), 1.0)
    # Weight temporal separation gently (0.6 scale) relative to unit-norm TF-IDF vectors
    ts_scaled = ((ts_arr - np.min(ts_arr)) / ts_span).reshape(-1, 1) * 0.6

    combined = np.hstack([tfidf_matrix, ts_scaled])

    clustering = DBSCAN(eps=0.72, min_samples=2, metric="euclidean")
    labels = clustering.fit_predict(combined)

    clusters: Dict[int, list] = defaultdict(list)
    noise_groups: Dict[tuple, list] = defaultdict(list)

    for idx, label in enumerate(labels):
        if label == -1:
            log = logs[idx]
            noise_groups[(log.service, log.error_category)].append(log)
        else:
            clusters[int(label)].append(logs[idx])

    next_id = (max(clusters.keys()) + 1) if clusters else 0
    for _, grp_logs in noise_groups.items():
        # Only turn noise points into standalone clusters if they contain ERROR/CRITICAL or >= 2 events
        has_severe = any(l.level in ("ERROR", "CRITICAL") for l in grp_logs)
        if has_severe or len(grp_logs) >= 2:
            clusters[next_id] = grp_logs
            next_id += 1

    return dict(clusters)
