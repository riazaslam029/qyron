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

## Machine Learning & Explainable AI Methodology

### Engineered Time-Window Features

| Feature | Description | Operational Signal |
| :--- | :--- | :--- |
| `log_count` | Total log events per window | Traffic surges or silent drops |
| `error_count` | `ERROR` + `CRITICAL` count | Absolute failure volume |
| `warn_count` | `WARN` count | Early degradation pressure |
| `error_rate` | Errors divided by window volume | Failure ratio independent of traffic |
| `warn_rate` | Warnings divided by window volume | Pre-failure warning saturation |
| `unique_template_ratio` | Distinct normalized templates / total logs | Collapses during repetitive error storms |
| `repeat_pattern_max` | Highest frequency of a single error template | Detects tight retry/crash loops |
| `mean_interarrival_sec` | Mean gap between consecutive events | Captures tight burstiness |
| `p95_latency_ms` | 95th percentile extracted latency | Isolates tail-latency spikes |
| `severity_entropy` | Shannon entropy across severity levels | Measures distribution shift |

### Model Guarantees & Honest Boundaries
- **No Fabricated Accuracy**: Unsupervised `IsolationForest` scores reflect statistical deviation from the observed dataset's own baseline. When datasets do not include ground-truth `is_anomaly` labels, QYRON explicitly reports `evaluation_metrics: null` rather than inventing accuracy numbers.
- **No Speculative Facts**: XAI explanations and incident hypotheses always separate observed log IDs and `σ` shifts from unconfirmed root-cause possibilities and list telemetry limitations.

---

## Database Schema & Security Controls

- **Multi-Tenant Isolation**: Every table (`log_batches`, `log_entries`, `ml_runs`, `anomalies`, `incidents`, `assistant_messages`) is strictly scoped by `user_id` enforced on the server via JWT bearer authentication.
- **Safe Ingestion**: Rejects executables (`MZ`, `\x7fELF`), archives, PDFs, binary null bytes, and payloads exceeding `MAX_UPLOAD_SIZE_MB` (default 10 MB). Uploaded log content is never executed.
- **API Reliability**: Pydantic v2 validation, centralized exception envelopes, structured stdout logging, and in-memory sliding-window IP rate limiting.
- **Secret Hygiene**: `JWT_SECRET_KEY`, `DATABASE_URL`, and optional `GEMINI_API_KEY` are loaded exclusively from environment variables and never exposed to client responses.

---

## Project Structure

```text
qyron/
├── backend/
│   ├── alembic/                 # Database migrations
│   ├── app/
│   │   ├── api/                 # Domain routers (auth, logs, ml, incidents, assistant, reports, demo, settings)
│   │   ├── core/                # Config, SQLAlchemy engine, bcrypt/JWT, rate limiter, exception handlers
│   │   ├── ml/                  # Preprocessor, Isolation Forest, XAI explainer, TF-IDF + DBSCAN clustering
│   │   ├── models/              # ORM models
│   │   ├── schemas/             # Pydantic v2 contracts
│   │   ├── services/            # Log parser, incident orchestration, assistant, PDF/CSV reports, demo data
│   │   └── utils/               # File & security validators
│   ├── sample_data/             # Realistic CSV, JSON, LOG, and labeled benchmark datasets
│   ├── tests/                   # Unit & integration pytest suite
│   ├── Dockerfile
│   └── requirements.txt
├── frontend/
│   ├── public/favicon.svg       # Custom geometric QYRON favicon
│   ├── src/
│   │   ├── components/          # QyronLogo, AppShell (with Cmd+K palette), UI primitives
│   │   ├── lib/                 # Typed API client, auth context, formatters, TS types
│   │   └── pages/               # Landing, Auth, Dashboard, Log Explorer, Anomaly Center, Incidents, Detail, Assistant, Reports, Settings
│   ├── Dockerfile
│   └── package.json
├── docs/screenshots/            # Verified UI screenshots
├── docker-compose.yml
└── .env.example
```

---

## Sample Datasets & Demo Sandbox

Included in `backend/sample_data/`:
- [production_app.log](backend/sample_data/production_app.log) — Multi-service server logs with a PostgreSQL pool exhaustion cascade
- [api_gateway.json](backend/sample_data/api_gateway.json) — Structured JSON gateway logs with upstream 504 latency spikes
- [labeled_benchmark.csv](backend/sample_data/labeled_benchmark.csv) — Labeled authentication brute-force dataset (`is_anomaly` column) for computing real Precision/Recall/F1/ROC-AUC

In-app **Demo Sandbox** scenarios (`POST /api/demo/load`):
- `all` (Full Production Suite), `normal`, `db_errors`, `auth_failures`, `api_latency`, `app_exceptions` — all transparently labeled `SYNTHETIC DEMO`.

---

## Installation & Running Locally

### 1. Environment Configuration
```bash
cp .env.example backend/.env
```
Local development defaults to SQLite (`sqlite:///./qyron.db`) for zero-setup startup. For PostgreSQL, set:
```env
DATABASE_URL=postgresql+psycopg://qyron:qyron_password@localhost:5432/qyron
```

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
| `POST` | `/api/logs/upload` | Validate, parse, deduplicate & auto-run ML pipeline |
| `GET` | `/api/logs` | Search, multi-facet filter, and paginate ingested logs |
| `POST` | `/api/ml/analyze` | Train/score Isolation Forest & run DBSCAN clustering |
| `GET` | `/api/ml/runs` | List ML runs with baseline stats & ground-truth metrics |
| `GET` | `/api/ml/anomalies` | List anomalous windows with XAI feature contributions |
| `GET` | `/api/incidents` | Filter and list grouped incidents |
| `GET` | `/api/incidents/{id}` | Full incident detail, timeline, logs, hypotheses, notes |
| `PATCH` | `/api/incidents/{id}` | Update status (`New`, `Investigating`, `Resolved`, `False Positive`) |
| `POST` | `/api/incidents/{id}/notes` | Add investigation note |
| `POST` | `/api/assistant/query` | Ask evidence-grounded investigation assistant |
| `GET` | `/api/reports/incidents/{id}/pdf` | Download incident PDF report |
| `GET` | `/api/reports/incidents/{id}/csv` | Download incident evidence CSV |
| `POST` | `/api/demo/load` | Load synthetic demo scenario |

---

## Testing

Run the automated backend unit & integration test suite:
```bash
cd backend
pytest -v
```

Type-check and build the frontend production bundle:
```bash
cd frontend
npm run build
```

---

## Limitations & Future Improvements

- **Current Limitations**: Unsupervised anomaly scoring depends on the uploaded dataset's internal baseline; compact uploads with fewer than 3 time windows fall back to rule-based scoring; and log lines alone cannot observe host-level CPU/memory/DB lock metrics without external infrastructure telemetry.
- **Planned Improvements**: Real-time OpenTelemetry/Syslog stream ingestion, cross-batch historical baseline persistence, Slack/PagerDuty alert webhooks, and distributed trace ID correlation.
