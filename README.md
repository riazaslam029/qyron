<div align="center">
  <img src="frontend/public/favicon.svg" alt="QYRON Logo" width="64" height="64" />
  <h1>QYRON — Autonomous System Intelligence</h1>
  <p><strong>Observe. Reason. Act.</strong></p>
  <p>
    An AI-powered production log intelligence and incident detection platform combining
    <strong>Isolation Forest</strong> anomaly scoring, <strong>TF-IDF + DBSCAN</strong> incident clustering,
    <strong>Explainable AI (XAI)</strong> feature attribution, and an evidence-grounded SRE investigation assistant.
  </p>

  <p>
    <img src="https://img.shields.io/badge/Python-3.13-3B82F6?style=flat-square&logo=python&logoColor=white" alt="Python 3.13" />
    <img src="https://img.shields.io/badge/FastAPI-0.115+-0EA5E9?style=flat-square&logo=fastapi&logoColor=white" alt="FastAPI" />
    <img src="https://img.shields.io/badge/React-19-2563EB?style=flat-square&logo=react&logoColor=white" alt="React 19" />
    <img src="https://img.shields.io/badge/TypeScript-5.7-3B82F6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Scikit--learn-IsolationForest%20%2B%20DBSCAN-8B5CF6?style=flat-square&logo=scikitlearn&logoColor=white" alt="Scikit-learn" />
    <img src="https://img.shields.io/badge/PostgreSQL%20%7C%20SQLite-SQLAlchemy%20%2B%20Alembic-1E293B?style=flat-square&logo=postgresql&logoColor=white" alt="Database" />
  </p>
</div>

---

## Visual Tour

### Landing Experience — *Observe. Reason. Act.*
![QYRON Landing Page](docs/screenshots/landing.png)

### Executive Intelligence Dashboard
Real-time KPIs, system health score, 5-minute bucketed log & error telemetry, severity distribution, error categories, and explicit `LIVE UPLOAD` vs `SYNTHETIC DEMO` provenance badges.
![QYRON Intelligence Dashboard](docs/screenshots/dashboard.png)

### Anomaly Detection & Explainable AI Center
Interactive Isolation Forest pipeline (`n_estimators=200`, `StandardScaler`), configurable contamination sensitivity, ground-truth evaluation metrics (`Precision`, `Recall`, `F1`, `ROC-AUC`), and per-window z-score feature attribution.
![QYRON Anomaly Detection & Explainable AI](docs/screenshots/anomalies.png)

### Incident Investigation Cockpit
TF-IDF + DBSCAN clustered incidents (`INC-YYYY-XXXXXX`), chronological timelines, evidence-backed root cause hypotheses with confidence caveats, investigation notes, and one-click PDF/CSV exports.
![QYRON Incident Investigation Cockpit](docs/screenshots/incident-detail.png)

### Evidence-Grounded AI Investigation Assistant
Context-bound SRE investigation Q&A backed by exact log IDs and anomaly scores. Uses `GEMINI_API_KEY` when configured on the backend, or runs deterministically offline via `qyron-evidence-engine`.
![QYRON AI Investigation Assistant](docs/screenshots/assistant.png)

---

## Problem Statement

Modern distributed applications emit thousands of heterogeneous log lines per minute across gateways, workers, authentication services, and databases. Static keyword rules either flood on-call engineers with repetitive alerts or miss multi-dimensional degradations—such as latency spikes paired with subtle error-rate drift and template collapse.

## How QYRON Solves It

1. **Observe (Smart Ingestion & Normalization)**: Parses CSV, JSON, JSONL, TXT, and standard `.log` / Apache streams; extracts timestamps, latencies, HTTP status codes, and source IPs; normalizes variable tokens (`<UUID>`, `<IP>`, `<HEX>`, `<NUM>`) into structural templates; and flags duplicate fingerprints.
2. **Reason (Isolation Forest + XAI)**: Aggregates logs into adaptive time windows, extracts 10 quantitative telemetry features, and runs `IsolationForest` alongside baseline z-score explainability (`σ` deviations, median shifts, representative logs, and honest sample-size caveats).
3. **Act (DBSCAN Clustering & Triage)**: Vectorizes anomalous log templates using `TfidfVectorizer` + normalized temporal distance and clusters related errors with `DBSCAN` into deduplicated incidents with timelines, working hypotheses, investigation notes, AI Q&A, and PDF/CSV reports.

---

## Architecture

```mermaid
flowchart LR
    UI["React 19 + Vite + TypeScript UI<br/>(Tailwind CSS v4, Recharts, Framer Motion)"] -->|JWT + REST| API["FastAPI Backend"]
    API --> VAL["File & Payload Validators<br/>(Size, Ext, Binary Signature Checks)"]
    VAL --> PARSER["Smart Log Parser & Deduplicator"]
    PARSER --> DB[("PostgreSQL / SQLite<br/>(SQLAlchemy + Alembic)")]
    DB --> PREP["Pandas Time-Window Feature Engineering<br/>(10 Telemetry Features)"]
    PREP --> IF["Scikit-learn Isolation Forest + XAI<br/>(Z-Score & Baseline Attribution)"]
    IF --> DBSCAN["TF-IDF + Temporal DBSCAN<br/>Incident Clustering"]
    DBSCAN --> DB
    DB --> REP["ReportLab PDF & CSV Exporter"]
    DB --> AST["Evidence-Grounded Assistant"]
    AST -->|Optional Backend Env Key| GEMINI["Google Gemini API"]
```

---
