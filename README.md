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
