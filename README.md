# CricInsight

**CricInsight** is a full-stack cricket analytics, Playing XI decision-support, and Data Warehousing / Business Intelligence (DWBI) platform. It pairs a **Next.js** analytical dashboard with a **FastAPI** service backed by a five-schema **PostgreSQL 16** warehouse (Data Vault 2.0 + Kimball Star Schema with SCD Type 2) and local DuckDB/Parquet lakehouse support.

---

## Architecture

| Layer | Directory | Stack | Responsibility |
| :--- | :--- | :--- | :--- |
| **Frontend** | `Frontend/` | Next.js (App Router), TypeScript, Recharts | Interactive dashboards for role-fit rankings, player splits, venue insights, Playing XI evaluation, and DWBI lineage/audit views. |
| **Backend API** | `Backend/api/` | FastAPI, Pydantic, Uvicorn | REST API exposing analytics, XI evaluation, and DWBI governance endpoints under `/api/v1`. |
| **ETL & Lakehouse** | `Backend/etl/` | Python 3.11+, DuckDB, Parquet | Ingests Cricsheet ball-by-ball JSON and Open-Meteo weather telemetry into `raw`, `staging`, `vault`, and `mart` layers with automated DQ checks. |
| **Warehouse** | `Backend/warehouse/` | PostgreSQL 16 (Docker) | Five-schema warehouse: `raw`, `staging`, `vault`, `mart`, and `audit`. |

---

## Repository Layout

```text
CricInsight/
├── Backend/
│   ├── api/                 # FastAPI app, routers, schemas, security, services
│   ├── docs/                # Kimball bus matrix documentation
│   ├── etl/                 # Pipeline, parsers, weather client, DQ, SCD2, mart loader
│   ├── lake/                # Raw Cricsheet JSON, seed CSVs, Open-Meteo cache
│   ├── lakehouse/           # Local DuckDB / Parquet analytical storage
│   ├── tests/               # Pipeline unit & integration tests
│   ├── warehouse/sql/       # DDL scripts (001_schemas → 005_audit)
│   ├── Dockerfile
│   ├── docker-compose.yml
│   ├── Makefile
│   └── .env.example
└── Frontend/
    ├── app/                 # App Router pages (/, /dwbi, /venues, /xi-builder)
    ├── components/          # Charts, SCD2 timeline, splits panel, layout UI
    ├── lib/                 # API client and formatting helpers
    ├── public/
    ├── package.json
    └── .env.example
```

---

## Quickstart

### 1. Start the Backend & Warehouse

```bash
cd Backend
cp .env.example .env
docker compose up -d postgres

python3 -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt -r api/requirements.txt -r tests/requirements.txt

export DATABASE_URL="postgresql://cric_admin:cric_secret_dev@localhost:5432/cricinsight"

# Seed rosters and trigger a sample SCD Type 2 role change
python -m etl.seed_rosters

# Ingest sample Cricsheet JSON + Open-Meteo weather telemetry
# (append --no-weather to skip live weather API requests)
python -m etl.pipeline \
  --dsn "$DATABASE_URL" \
  --cricsheet-dir lake/raw/cricsheet \
  --venues-csv lake/raw/venue_coordinates.csv

# Project batch into Kimball marts using the run_id printed above
python -m etl.mart_loader --dsn "$DATABASE_URL" --batch-run-id "<RUN_ID>"

# Start FastAPI
uvicorn api.main:app --reload --port 8000
```

OpenAPI docs are served at `http://localhost:8000/docs`.

### 2. Start the Frontend

```bash
cd Frontend
cp .env.example .env.local
npm install
npm run dev
```

The application is served at `http://localhost:3000`.

---

## Documentation

- [`Backend/README.md`](Backend/README.md) — Warehouse schemas, ETL modules, lakehouse structure, API endpoints, and testing.
- [`Frontend/README.md`](Frontend/README.md) — App Router pages, UI components, environment configuration, and build scripts.