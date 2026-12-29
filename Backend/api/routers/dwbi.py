import json

from fastapi import APIRouter, Depends, Header, HTTPException, Query

from etl.common import Db
from etl.pipeline import run_pipeline

from ..db import get_db
from ..schemas_dwbi import EtlRunRequest
from ..security import require

router = APIRouter(prefix="/api/v1", dependencies=[Depends(require("viewer"))])

BUS = {"dimensions": ["dim_player", "dim_team", "dim_venue", "dim_condition", "dim_match_context", "dim_date"],
       "facts": {"fact_player_innings": ["dim_player", "dim_team", "dim_venue", "dim_condition", "dim_match_context", "dim_date"],
                 "fact_ball_events": ["dim_player", "dim_venue", "dim_condition", "dim_match_context", "dim_date"],
                 "fact_match_conditions": ["dim_venue", "dim_condition", "dim_date"]},
       "lineage": ["lake/raw", "raw.files", "staging.*", "vault.*", "mart.*"]}


def decode(row: dict) -> dict:
    return {**row, "row_counts": json.loads(row["row_counts"] or "{}")}


@router.get("/dwbi/bus-matrix")
def bus_matrix():
    return BUS


@router.get("/dwbi/runs")
def runs(limit: int = Query(20, ge=1, le=100), offset: int = Query(0, ge=0), db: Db = Depends(get_db)):
    return {"items": [decode(r) for r in db.rows(
        "SELECT * FROM audit.etl_runs ORDER BY started_at DESC LIMIT %s OFFSET %s", [limit, offset])]}


@router.get("/dwbi/runs/{run_id}")
def run_detail(run_id: str, db: Db = Depends(get_db)):
    found = db.rows("SELECT * FROM audit.etl_runs WHERE run_id = %s", [run_id])
    if not found:
        raise HTTPException(404, "run not found")
    return {**decode(found[0]), "quarantine": db.rows("SELECT * FROM audit.quarantine_records WHERE run_id = %s", [run_id])}


@router.get("/dwbi/dq-checks")
def dq_checks(db: Db = Depends(get_db)):
    return {"items": db.rows("""SELECT * FROM audit.dq_results WHERE run_id =
        (SELECT run_id FROM audit.etl_runs WHERE status = 'success' ORDER BY started_at DESC LIMIT 1) ORDER BY check_name""")}


@router.get("/dwbi/scd2/players/{player_id}/history")
def history(player_id: str, db: Db = Depends(get_db)):
    rows = db.rows("SELECT * FROM mart.dim_player WHERE player_natural_id = %s ORDER BY valid_from", [player_id])
    if not rows:
        raise HTTPException(404, "player not found")
    return {"player_id": player_id, "versions": rows}


@router.post("/etl/run", dependencies=[Depends(require("admin_etl"))])
def etl_run(body: EtlRunRequest, idempotency_key: str | None = Header(None), db: Db = Depends(get_db)):
    return run_pipeline(db, body.mode, body.dry_run, body.fixture, idempotency_key)
