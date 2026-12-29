# CricInsight backend

```
lake/raw -> raw.files -> staging -> vault (hubs/links/sats) -> mart (star, SCD2) -> FastAPI
                                                                 \-> lakehouse/ (Parquet via DuckDB)
                 audit: runs, quarantine, DQ results, XI scenarios
```

## Run
    cp .env.example .env
    docker compose up --build          # loads fixtures, serves http://localhost:8000/docs
    docker compose run --rm api pytest -q
    make snapshot                      # DuckDB Parquet snapshot

Send `X-API-Key` (dev-viewer, dev-analyst, dev-admin) on every `/api/v1` call. Change these keys before sharing the app.

## Data
The bundled match, roster and weather files are **synthetic**. For real data, add Cricsheet JSON files to
`lake/raw/cricsheet/`, list each venue in `venue_coordinates.csv`, and add rosters to `rosters.csv`
(`player_id` = Cricsheet registry id). Then run `make etl`. Drop `--offline` to fetch weather from Open-Meteo.

## Assumptions and limits
- The earliest known player profile applies to all earlier dates. SCD2 windows are `[valid_from, valid_to)`.
- Players with no roster row get an inferred profile with role `unknown`.
- Cricsheet fields are parsed from my knowledge of its JSON format; check them against real files.
- Weather covers 14:00-22:59 local time. Condition, pitch and role-fit thresholds are T20-oriented heuristics.
- Venue par and pitch type use all loaded matches, including the one being rated (no point-in-time par).
- Facts are rebuilt on every run; fine for a capstone, slow for very large history.
- The spec's `dw_vault` / `dw_mart` schemas are named `vault` / `mart`.
- Not built: ESPNcricinfo connector, Cricsheet CSV, JWT, PII redaction, Alembic, SQLAlchemy, pydantic-settings,
  dbt, scheduler, PDF export, arm-angle matchups, cursor pagination.

## Viva Q&A mapping
| Question | Where to point |
|---|---|
| Why a data lake? | `lake/raw`, `raw.files` keeps the payload by content hash (append-only) |
| Why Data Vault? | `003_vault.sql`, `load_sat` in `etl/pipeline.py` (hash_diff, end-dating) |
| How does SCD2 work? | `etl/sql/scd2_dim_player.sql`, `/api/v1/dwbi/scd2/players/{id}/history` |
| Kimball bus? | `docs/bus_matrix.md`, `/api/v1/dwbi/bus-matrix` |
| Lakehouse? | `etl/lakehouse.py` (immutable snapshot_id partitions and manifest) |
| How do you know the numbers are right? | `etl/dq.py`, `/api/v1/dwbi/dq-checks` |
| Idempotency? | `test_end_to_end_reconciles_and_is_idempotent` |
| Bad data? | `audit.quarantine_records` |
