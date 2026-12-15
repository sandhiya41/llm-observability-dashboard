# AetherPulse — Global LLM Observability Dashboard

- **Live Dashboard:** https://aetherpulse-web.onrender.com

A full-stack, cloud-ready **LLM Observability, Cost Analytics, OpenTelemetry Tracing, and Intelligent Failure Detection Platform** built with **React + Tailwind CSS + Chart.js (PWA)** and **Python FastAPI + SQLAlchemy + Alembic + PostgreSQL**.

## Architecture

```
[ Mobile 4G/5G / Desktop Browser (React PWA on Vercel or Render) ]
         │  HTTPS REST + WSS WebSockets
         ▼
[ FastAPI Backend (Render Web Service, Auto-Restart + /api/v1/health) ]
         │  SQLAlchemy + Alembic + psycopg3
         ▼
[ Managed PostgreSQL Database (Private Network / SSL) ]
         │
         ├──► OpenAI API (Live completions, LLM-as-a-judge, Root-cause AI)
         ├──► OpenTelemetry & Langfuse-compatible Ingestion (/api/v1/ingest/trace)
         └──► Python ML Anomaly Engine (Z-score latency/token/error detection)
```

## Key Features (15 Pages, 8 Core Modules, 8 AI Capabilities)

- **Public Homepage (`/`)**: Accessible worldwide without login, displays API operational status, simulated public telemetry preview, and a **Share Website** button (native Web Share API + Copy Link).
- **Real-Time Monitoring (`/app/monitoring`)**: Live WebSocket stream, request/token/latency metrics, and interactive LLM probe.
- **Cost & Token Analytics (`/app/tokens`, `/app/costs`)**: Input/output token velocity, daily/weekly/monthly spend, model cost comparison, spike detection, and linear regression spend forecasting.
- **Performance & Trace Explorer (`/app/performance`, `/app/traces`)**: p50/p95/p99 latency percentiles, throughput, OpenTelemetry span waterfalls, and failed stage inspection.
- **AI Quality Evaluation (`/app/evaluations`)**: Clearly distinguishes **Automated Quality Estimates** (`heuristic_v1` / `openai_llm_judge`) from **Human-Verified Factual Accuracy**.
- **Intelligent Failure Detection (`/app/errors`)**: Z-score anomaly scanning, error clustering, suspicious prompt/token-burst detection, and AI root-cause reports.
- **Alerts, Settings & Admin RBAC (`/app/alerts`, `/app/settings`, `/app/admin`)**: Configurable thresholds, optional SMTP email notifications, SHA-256 hashed SDK ingestion API keys, and role-based admin controls.

## Local Quick Start

### 1. Backend
```bash
cd backend
cp .env.example .env
python -m venv .venv
# Windows: .venv\Scripts\activate  |  macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```

### 2. Frontend
```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

Open `http://localhost:5173`. Demo credentials (if `SEED_DEMO_DATA=true`):
- Engineer: `engineer@aetherpulse.ai` / `EngineerDemo#2026`
- Admin: `admin@aetherpulse.ai` / `AdminDemo#2026`

## Cloud Deployment

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for step-by-step instructions to deploy Frontend (Vercel/Render), Backend (Render), and Managed PostgreSQL without exposing secrets.
