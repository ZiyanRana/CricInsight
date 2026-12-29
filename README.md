# CricInsight (`cricinsight-dwbi`)

**CricInsight** is an end-to-end Data Warehousing and Business Intelligence (DWBI) backend for cricket analytics and Playing XI decision support. It ingests ball-by-ball Cricsheet match JSON files and historical Open-Meteo weather telemetry, models them through a five-schema PostgreSQL warehouse (Data Vault 2.0 + Kimball Star Schema with SCD Type 2), and exposes analytical and audit endpoints via FastAPI.

---

## Architecture Overview

The PostgreSQL 16 warehouse is strictly partitioned into five schemas representing each DWBI layer:

| Schema    | Layer               | Purpose                                                                                                                            |
| :-------- | :------------------ | :--------------------------------------------------------------------------------------------------------------------------------- |
| `raw`     | Data Lake Intake    | Immutable, deduplicated raw JSON payloads from Cricsheet and Open-Meteo.                                                           |
| `staging` | Cleansing & Prep    | Normalized, typed match, delivery, and weather records ready for Vault loading.                                                    |
| `vault`   | Data Vault 2.0      | Audit-ready Hubs, Links, and Satellites using deterministic SHA-256 hash keys and `hash_diff` change detection.                    |
| `mart`    | Kimball Star Schema | Conformed dimensions (`dim_player` with **SCD Type 2**, `dim_venue`, `dim_date`, `dim_weather`) and `fact_player_innings`.         |
| `audit`   | Governance & DQ     | ETL run logs (`etl_runs`), malformed record quarantine (`quarantine_records`), and automated reconciliation checks (`dq_results`). |

---

## Tech Stack

- **Database:** PostgreSQL 16 (via Docker Compose)
- **Lakehouse / Analytical Storage:** DuckDB & Parquet (local raw/cache support)
- **ETL & SCD Type 2:** Python 3.11+
- **API:** FastAPI + Pydantic + Uvicorn
- **Testing:** pytest

---

## Repository Structure

```text
cricinsight-dwbi/
├── docker-compose.yml            # PostgreSQL 16 local service
├── requirements.txt              # Core ETL dependencies
├── warehouse/
│   └── sql/                      # Schema DDLs (001_schemas → 005_audit)
├── etl/
│   ├── pipeline.py               # Cricsheet + Open-Meteo → raw, staging, vault
│   ├── scd2_runner.py            # SCD Type 2 upsert runner for dim_player
│   ├── mart_loader.py            # Vault/staging → Kimball mart projection
│   ├── seed_rosters.py           # Demo roster seed + SCD2 role-change example
│   └── sql/                      # scd2_dim_player.sql & project_mart.sql
├── api/
│   ├── main.py                   # FastAPI application entrypoint
│   ├── db.py                     # PostgreSQL connection helper
│   ├── schemas.py                # Analytics & XI evaluation Pydantic models
│   ├── schemas_dwbi.py           # DWBI audit & lineage Pydantic models
│   └── routers/                  # analytics.py & dwbi.py
├── lake/
│   ├── raw/                      # Sample Cricsheet JSON & venue_coordinates.csv
│   └── cache/open_meteo/         # Local weather API response cache (gitignored)
└── tests/
    └── test_dwbi_pipeline.py     # Unit and integration tests
```

---

## Quickstart (Local Backend)

### 1. Start PostgreSQL

```bash
docker compose up -d postgres
```

### 2. Set Up Python Environment

```bash
python3 -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt -r api/requirements.txt -r tests/requirements.txt
export DATABASE_URL="postgresql://cric_admin:cric_secret_dev@localhost:5432/cricinsight"
```

### 3. Seed Rosters & Run the ETL Pipeline

```bash
# Seed players and trigger a sample SCD Type 2 role change (Shaheen Afridi)
python -m etl.seed_rosters

# Ingest sample Cricsheet JSON + historical weather into staging and Vault
# (add --no-weather to skip live Open-Meteo API calls)
python -m etl.pipeline \
  --dsn "$DATABASE_URL" \
  --cricsheet-dir lake/raw/cricsheet \
  --venues-csv lake/raw/venue_coordinates.csv

# Project the staged batch into Kimball marts (use the run_id printed above)
python -m etl.mart_loader --dsn "$DATABASE_URL" --batch-run-id "<RUN_ID>"
```

### 4. Run Tests

```bash
TEST_DATABASE_URL="$DATABASE_URL" pytest tests/test_dwbi_pipeline.py
```

### 5. Launch FastAPI

```bash
uvicorn api.main:app --reload --port 8000
```

Interactive OpenAPI documentation is available at `http://localhost:8000/docs`.

---

## Key Backend Endpoints

### Analytics & Decision Support

- `POST /api/v1/rankings/role-fit` — Weighted player role-fit rankings with score breakdowns.
- `GET /api/v1/players/{player_sk}/splits` — Situational player splits by format, chase context, weather, and pitch.
- `POST /api/v1/xi/evaluate` — Evaluates a Playing XI for role balance, bowling depth, and swap suggestions.

### DWBI Governance & Audit

- `GET /api/v1/dwbi/bus-matrix` — Kimball Bus matrix and Data Vault lineage metadata.
- `GET /api/v1/dwbi/scd2/players/{player_natural_id}/history` — Full SCD Type 2 version timeline.
- `GET /api/v1/dwbi/runs` & `GET /api/v1/dwbi/runs/{run_id}` — ETL batch logs and quarantine samples.
- `GET /api/v1/dwbi/dq-checks` — Automated data quality and run-reconciliation check results.
