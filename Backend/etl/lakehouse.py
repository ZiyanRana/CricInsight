"""Versioned Parquet snapshots of ball events. CLI: python -m etl.lakehouse"""
import csv
import hashlib
import json
import os
import tempfile
from pathlib import Path

from .common import LAKE, Db, now

QUERY = """SELECT c.format, c.season, b.match_id, b.innings_no, b.over_no, b.ball_seq, bat.player_natural_id AS batter,
 bowl.player_natural_id AS bowler, b.venue_sk, b.condition_sk, b.phase, b.legal, b.runs_batter, b.runs_total, b.bowler_wicket
 FROM mart.fact_ball_events b JOIN mart.dim_match_context c ON c.context_sk = b.context_sk
 JOIN mart.dim_player bat ON bat.player_sk = b.batter_sk JOIN mart.dim_player bowl ON bowl.player_sk = b.bowler_sk
 ORDER BY b.match_id, b.innings_no, b.over_no, b.ball_seq"""


def snapshot(db: Db, root: Path = LAKE.parent / "lakehouse") -> dict:
    import duckdb

    rows = db.rows(QUERY)
    if not rows:
        raise RuntimeError("no ball events to snapshot; run the pipeline first")
    snapshot_id = hashlib.sha256(json.dumps(rows, sort_keys=True).encode()).hexdigest()[:16]
    target = root / "ball_events" / f"snapshot_id={snapshot_id}"
    if not target.exists():  # immutable: identical data -> identical snapshot
        target.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.NamedTemporaryFile("w", newline="", suffix=".csv", delete=False) as fh:
            writer = csv.DictWriter(fh, fieldnames=list(rows[0]))
            writer.writeheader()
            writer.writerows(rows)
        duckdb.connect().execute(
            f"COPY (SELECT * FROM read_csv_auto('{fh.name}', sample_size=-1)) TO '{target.as_posix()}' "
            "(FORMAT PARQUET, PARTITION_BY (format, season))")
        os.unlink(fh.name)
        manifest = {"snapshot_id": snapshot_id, "created_at": now(), "rows": len(rows)}
        (target.parent / f"manifest_{snapshot_id}.json").write_text(json.dumps(manifest))
    return {"snapshot_id": snapshot_id, "rows": len(rows), "path": str(target)}


if __name__ == "__main__":
    import psycopg

    with psycopg.connect(os.environ["DATABASE_URL"]) as conn:
        print(snapshot(Db(conn)))
