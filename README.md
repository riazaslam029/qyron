# QYRON — Autonomous System Intelligence

**Observe. Reason. Act.**

QYRON is an AI-powered autonomous system intelligence platform that analyzes production telemetry and logs, detects unusual behavior using **Isolation Forest**, groups related failures via **TF-IDF + DBSCAN**, provides **Explainable AI (XAI)** feature attribution, and supports evidence-grounded incident investigation (optional Gemini API with deterministic offline fallback).

---

## Problem Statement

Modern distributed services emit thousands of heterogeneous log lines per minute across gateways, workers, databases, and auth layers. Traditional keyword alerts either flood on-call engineers with noise or miss novel multi-dimensional failures such as latency spikes paired with subtle error-rate drift.

## Solution

QYRON turns raw operational logs into structured, autonomous incident intelligence:
1. **Observe (Ingest & Normalize)**: Parses CSV, JSON/JSONL, TXT, and standard server `.log` files, extracts timestamps/latencies/HTTP statuses, categorizes failure domains, normalizes message templates, and flags exact duplicate fingerprints.
2. **Reason (Isolation Forest + XAI)**: Aggregates logs into time windows, engineers 10 telemetry features, and runs `IsolationForest` (`StandardScaler` + `n_estimators=200`) with configurable contamination sensitivity, per-feature z-score explanations, and explicit confidence boundaries.
3. **Act (DBSCAN Clustering & Evidence Triage)**: Vectorizes anomalous log templates via `TfidfVectorizer` + normalized temporal proximity and clusters related failures using `DBSCAN` into unique incidents (`INC-YYYY-XXXXXX`) with timelines, hypotheses, PDF/CSV reports, and an evidence-only investigation assistant.

---

## Architecture Diagram

```mermaid
flowchart LR
    U[React + Vite + TypeScript UI] -->|JWT + REST| API[FastAPI Backend]
    API --> VAL[File & Payload Validators]
    VAL --> PARSER[Smart Log Parser & Deduplicator]
    PARSER --> DB[(PostgreSQL / SQLite)]
    DB --> PREP[Pandas Time-Window Feature Engineering]
    PREP --> IF[Scikit-learn Isolation Forest + XAI]
    IF --> DBSCAN[TF-IDF + DBSCAN Incident Clustering]
    DBSCAN --> DB
    DB --> REP[ReportLab PDF & CSV Exporter]
    DB --> AST[Evidence-Grounded Assistant]
    AST -->|Optional Env Key| GEMINI[Gemini API]
```

---

## Core Features

- **Intelligence Dashboard**: Live KPIs (total logs, errors, warnings, anomalies, active incidents, health score), activity timeline, severity & error category distributions, and transparent `LIVE UPLOAD` vs `SYNTHETIC DEMO` provenance badges.
- **Smart Log Analyzer**: Multi-format upload, search, severity/service/category/date-range filters, pagination, duplicate hiding, and raw payload inspection.
- **ML Anomaly Center**: Configurable contamination slider and aggregation window, run history, feature contribution breakdowns, and ground-truth evaluation metrics (`Precision`, `Recall`, `F1`, `ROC-AUC`) when labeled datasets are provided.
- **Incident Management & Details**: Lifecycle tracking (`New`, `Investigating`, `Resolved`, `False Positive`), chronological timelines, investigation notes, and evidence-backed hypotheses.
- **AI Investigation Assistant**: Context-bound Q&A ("Why was this incident detected?", "What happened before this error?", "Which errors are related?", "What should I investigate next?", "Summarize this incident.") with deterministic offline fallback when `GEMINI_API_KEY` is unset.
- **Report Generator**: Downloadable PDF postmortems and CSV evidence exports per incident or workspace-wide.
- **Demo Sandbox**: One-click synthetic scenarios (Normal, DB Exhaustion, Auth Failures, API Latency, App Exceptions) clearly labeled as synthetic.

---

## Technology Stack

- **Frontend**: React 19, Vite, TypeScript, Tailwind CSS v4, Radix UI / custom tactile primitives, Recharts, Lucide Icons, Framer Motion
- **Backend**: Python 3.13, FastAPI, Pydantic v2, SQLAlchemy 2, Alembic, PostgreSQL (`psycopg`), ReportLab, bcrypt, python-jose (JWT)
- **Machine Learning**: Scikit-learn (`IsolationForest`, `DBSCAN`, `TfidfVectorizer`, `StandardScaler`), Pandas, NumPy
- **Optional AI**: Google Gemini API via backend `GEMINI_API_KEY`

---

## Installation & Local Setup

### 1. Environment Configuration
Copy `.env.example` to `backend/.env`:
```bash
cp .env.example backend/.env
```
By default, local development uses SQLite (`sqlite:///./qyron.db`) so it runs immediately without an external database server. For PostgreSQL, set `DATABASE_URL=postgresql+psycopg://qyron:qyron_password@localhost:5432/qyron`.

### 2. Backend Setup
```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```

### 3. Frontend Setup
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`.

### 4. Docker Compose (PostgreSQL + Backend + Frontend)
```bash
docker compose up --build
```

---

## Key API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/health` | Database connectivity & Gemini configuration status |
| `POST` | `/api/auth/register` | Create isolated user workspace & return JWT |
| `POST` | `/api/auth/login` | Authenticate user & return JWT |
| `POST` | `/api/logs/upload` | Validate, parse, deduplicate & optionally run ML |
| `GET` | `/api/logs` | Search, filter, paginate ingested logs |
| `POST` | `/api/ml/analyze` | Execute Isolation Forest + TF-IDF/DBSCAN pipeline |
| `GET` | `/api/ml/anomalies` | List scored windows with XAI feature contributions |
| `GET` | `/api/incidents` | List grouped incidents |
| `GET` | `/api/incidents/{id}` | Incident details, timeline, logs, hypotheses, notes |
| `PATCH` | `/api/incidents/{id}` | Update incident status/severity/title |
| `POST` | `/api/incidents/{id}/notes` | Add investigation note |
| `POST` | `/api/assistant/query` | Ask evidence-grounded assistant |
| `GET` | `/api/reports/incidents/{id}/pdf` | Download incident PDF report |
| `GET` | `/api/reports/incidents/{id}/csv` | Download incident evidence CSV |
| `POST` | `/api/demo/load` | Load synthetic demo scenario |

---

## Testing Instructions

Run the automated backend test suite (log parsing, file validation, ML preprocessing, Isolation Forest, DBSCAN clustering, API integration, and user data isolation):
```bash
cd backend
pytest -v
```
Sample test datasets are available in `backend/sample_data/`:
- `production_app.log`
- `api_gateway.json`
- `labeled_benchmark.csv` (includes `is_anomaly` ground-truth labels)

---

## Screenshots

- `[Screenshot Placeholder: QYRON Landing Page — Observe. Reason. Act.]`
- `[Screenshot Placeholder: QYRON Intelligence Dashboard & Telemetry Charts]`
- `[Screenshot Placeholder: QYRON Anomaly Center & Explainable AI Attribution]`
- `[Screenshot Placeholder: QYRON Incident Investigation Cockpit & AI Assistant]`

---

## Limitations & Future Improvements

- **Limitations**: Unsupervised Isolation Forest detects statistical deviations relative to the uploaded dataset's own baseline; very short files (< 3 time windows) fall back to rule-based scoring, and log entries alone cannot observe host-level metrics (CPU, memory, DB locks) without external telemetry.
- **Future Improvements**: Real-time log streaming ingestion (OpenTelemetry/Syslog collectors), persistent model registry across historical baselines, Slack/PagerDuty webhook alerting, and distributed trace correlation.
