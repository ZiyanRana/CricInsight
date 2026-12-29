# CricInsight Backend (`cricinsight-dwbi`)

The **CricInsight Backend** is an end-to-end Data Warehousing, Business Intelligence (DWBI), and analytics service for cricket performance and Playing XI decision support. It ingests ball-by-ball Cricsheet match JSON files and historical Open-Meteo weather data, transforms them through a five-schema PostgreSQL 16 warehouse (Data Vault 2.0 + Kimball Star Schema with SCD Type 2), and serves REST endpoints via FastAPI.

---

## Warehouse Architecture

PostgreSQL 16 is partitioned into five schemas separating ingestion, cleansing, enterprise history, analytics, and governance:

| Schema | Layer | Purpose |
| :--- | :--- | :--- |
| `raw` | Data Lake Intake | Immutable, deduplicated raw JSON payloads from Cricsheet and Open-Meteo. |
| `staging` | Cleansing & Prep | Normalized, typed match, delivery, and weather records prepared for Vault loading. |
| `vault` | Data Vault 2.0 | Audit-ready Hubs, Links, and Satellites with deterministic SHA-256 hash keys and `hash_diff` change detection. |
| `mart` | Kimball Star Schema | Conformed dimensions (`dim_player` with **SCD Type 2**, `dim_venue`, `dim_date`, `dim_weather`) and `fact_player_innings`. |
| `audit` | Governance & DQ | ETL run logs (`etl_runs`), malformed record quarantine (`quarantine_records`), and automated reconciliation checks (`dq_results`). |

---

## Tech Stack

- **Database:** PostgreSQL 16 (Docker Compose)
- **Lakehouse / Local Analytics:** DuckDB & Parquet (`lakehouse/`, `lake/`)
- **ETL & Data Modeling:** Python 3.11+
- **API:** FastAPI, Pydantic, Uvicorn
- **Testing:** pytest
- **Containerization & Automation:** Docker, Docker Compose, Make

---

## Directory Structure

```text
Backend/
├── api/
│   ├── main.py                  # FastAPI application entrypoint
│   ├── db.py                    # PostgreSQL connection management
│   ├── security.py              # API security utilities
│   ├── services.py              # Analytics and domain logic layer
│   ├── schemas.py               # Analytics & XI evaluation Pydantic models
│   ├── schemas_dwbi.py          # DWBI audit & lineage Pydantic models
│   ├── requirements.txt         # API dependencies
│   └── routers/
│       ├── analytics.py         # Role-fit, splits, and Playing XI routes
│       └── dwbi.py              # Bus matrix, SCD2, runs, and DQ routes
├── docs/
│   └── bus_matrix.md            # Kimball bus matrix reference
├── etl/
│   ├── common.py                # Shared ETL helpers
│   ├── dq.py                    # Automated data quality & reconciliation checks
│   ├── lakehouse.py             # DuckDB / Parquet lakehouse utilities
│   ├── parsers.py               # Cricsheet JSON and CSV parsers
│   ├── pipeline.py              # Ingestion → raw, staging, vault
│   ├── scd2_runner.py           # SCD Type 2 upsert runner for dim_player
│   ├── mart_loader.py           # Vault/staging → Kimball mart projection
│   ├── seed_rosters.py          # Demo roster seed + SCD2 role-change example
│   ├── weather.py               # Open-Meteo telemetry client & caching
│   └── sql/
│       ├── project_mart.sql     # Mart projection SQL
│       └── scd2_dim_player.sql  # SCD Type 2 SQL logic
├── lake/
│   ├── raw/
│   │   ├── cricsheet/           # Sample match JSON files
│   │   ├── player_aliases.csv   # Player alias mapping seed
│   │   ├── rosters.csv          # Roster seed data
│   │   └── venue_coordinates.csv # Venue lat/lon mapping
│   └── cache/open_meteo/        # Cached Open-Meteo JSON responses
├── lakehouse/                   # Local lakehouse storage
├── warehouse/
│   └── sql/                     # Ordered DDL scripts (001_schemas → 005_audit)
├── tests/
│   ├── requirements.txt         # Test dependencies
│   └── test_dwbi_pipeline.py    # Unit and integration tests
├── Dockerfile
├── docker-compose.yml           # PostgreSQL 16 service
├── Makefile
├── .env.example
└── requirements.txt             # Core ETL dependencies
```

---

## Setup & Usage

### 1. Environment & Database

```bash
cp .env.example .env
docker compose up -d postgres
```

```bash
python3 -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt -r api/requirements.txt -r tests/requirements.txt
export DATABASE_URL="postgresql://cric_admin:cric_secret_dev@localhost:5432/cricinsight"
```

### 2. Seed Rosters & Run ETL

```bash
# Seed players and generate a sample SCD Type 2 role change
python -m etl.seed_rosters

# Ingest sample Cricsheet JSON + Open-Meteo weather into staging and Vault
# Add --no-weather to skip live Open-Meteo API calls
python -m etl.pipeline \
  --dsn "$DATABASE_URL" \
  --cricsheet-dir lake/raw/cricsheet \
  --venues-csv lake/raw/venue_coordinates.csv

# Project the staged batch into Kimball marts (use the run_id printed above)
python -m etl.mart_loader --dsn "$DATABASE_URL" --batch-run-id "<RUN_ID>"
```

### 3. Run Tests

```bash
TEST_DATABASE_URL="$DATABASE_URL" pytest tests/test_dwbi_pipeline.py
```

### 4. Start the API

```bash
uvicorn api.main:app --reload --port 8000
```

Interactive OpenAPI documentation is available at `http://localhost:8000/docs`.

---

## API Reference

### Analytics & Decision Support

- `POST /api/v1/rankings/role-fit` — Weighted player role-fit rankings with score breakdowns.
- `GET /api/v1/players/{player_sk}/splits` — Situational player splits by format, chase context, weather, and pitch.
- `POST /api/v1/xi/evaluate` — Evaluates a Playing XI for role balance, bowling depth, and swap suggestions.

### DWBI Governance & Audit

- `GET /api/v1/dwbi/bus-matrix` — Kimball Bus Matrix and Data Vault lineage metadata.
- `GET /api/v1/dwbi/scd2/players/{player_natural_id}/history` — Full SCD Type 2 version timeline.
- `GET /api/v1/dwbi/runs` & `GET /api/v1/dwbi/runs/{run_id}` — ETL batch logs and quarantine samples.
- `GET /api/v1/dwbi/dq-checks` — Automated data quality and run-reconciliation check results.