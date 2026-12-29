"""Lake -> raw -> staging -> vault -> mart -> DQ, in one transaction.

CLI: python -m etl.pipeline [--full] [--dry-run] [--offline]
"""
import argparse
import hashlib
import json
import logging
import os
import time
import uuid

from . import weather as weather_api
from .common import LAKE, Db, apply_schema, hash_diff, hash_key, now
from .dq import run_checks
from .mart_loader import load_mart
from .parsers import ParseError, parse_cricsheet, parse_weather
from .seed_rosters import aliases, load_rosters, slug, venue_index

log = logging.getLogger("cricinsight.etl")


def load_sat(db: Db, name: str, hk: str, sub_key: str, payload: dict, source: str, ts: str) -> None:
    """Insert only when hash_diff changes; end-date the superseded row."""
    table, diff = f"vault.sat_{name}", hash_diff(payload)
    current = db.rows(f"SELECT hash_diff FROM {table} WHERE hk = %s AND sub_key = %s AND load_end_dts IS NULL", [hk, sub_key])
    if current and current[0]["hash_diff"] == diff:
        return
    if current:
        db.execute(f"UPDATE {table} SET load_end_dts = %s WHERE hk = %s AND sub_key = %s AND load_end_dts IS NULL", [ts, hk, sub_key])
    db.insert(table, {"hk": hk, "sub_key": sub_key, "hash_diff": diff, "payload": json.dumps(payload, default=str),
                      "load_dts": ts, "record_source": source}, ignore=False)


def hub(db: Db, kind: str, business_key: str, source: str, ts: str) -> str:
    hk = hash_key(business_key)
    db.insert(f"vault.hub_{kind}", {"hk": hk, f"{kind}_id": business_key, "load_dts": ts, "record_source": source})
    return hk


def load_match(db: Db, parsed: dict, digest: str, path: str, ts: str) -> None:
    match, mid = dict(parsed["match"]), parsed["match"]["match_id"]
    venue_name, city = match.pop("venue"), match.pop("city")
    for table in ("matches", "match_players", "match_totals", "deliveries"):
        db.execute(f"DELETE FROM staging.{table} WHERE match_id = %s", [mid])
    db.insert("staging.venues", {"venue_id": match["venue_id"], "venue_name": venue_name, "city": city})
    db.insert("staging.matches", {**match, "content_hash": digest}, ignore=False)
    hm = hub(db, "match", mid, path, ts)
    hv = hub(db, "venue", match["venue_id"], path, ts)
    link = {"load_dts": ts, "record_source": path}
    db.insert("vault.link_match_venue", {"hk": hash_key(mid, match["venue_id"]), "hk_match": hm, "hk_venue": hv, **link})
    for team in (match["team1"], match["team2"]):
        ht = hub(db, "team", team, path, ts)
        db.insert("vault.link_match_teams", {"hk": hash_key(mid, team), "hk_match": hm, "hk_team": ht, **link})
    load_sat(db, "match_details", hm, "", match, path, ts)
    for p in parsed["players"]:
        db.insert("staging.match_players", p)
        hp = hub(db, "player", p["player_id"], path, ts)
        ht = hub(db, "team", p["team"], path, ts)
        db.insert("vault.link_player_match_participation", {
            "hk": hash_key(p["player_id"], mid, p["team"]), "hk_player": hp, "hk_match": hm, "hk_team": ht, **link})
        if not db.rows("SELECT 1 AS x FROM vault.sat_player_profile WHERE hk = %s", [hp]):
            load_sat(db, "player_profile", hp, "inferred",
                     {"full_name": p["name"], "role_tag": "unknown", "team_name": p["team"]}, path, ts)
    seen = set()
    for d in parsed["deliveries"]:
        db.insert("staging.deliveries", d, ignore=False)
        sub = f"{d['innings_no']}.{d['over_no']}.{d['ball_seq']}"
        seen.add(sub)
        load_sat(db, "delivery_metrics", hm, sub, d, path, ts)
    for old in db.rows("SELECT sub_key FROM vault.sat_delivery_metrics WHERE hk = %s AND load_end_dts IS NULL", [hm]):
        if old["sub_key"] not in seen:
            db.execute("UPDATE vault.sat_delivery_metrics SET load_end_dts = %s WHERE hk = %s AND sub_key = %s "
                       "AND load_end_dts IS NULL", [ts, hm, old["sub_key"]])
    for t in parsed["totals"]:
        db.insert("staging.match_totals", t)


def run_pipeline(db: Db, mode: str = "incremental", dry_run: bool = False, offline: bool = True,
                 idempotency_key: str | None = None) -> dict:
    apply_schema(db)
    db.commit()
    if not db.sqlite:
        db.execute("SELECT pg_advisory_xact_lock(424242)")  # one pipeline at a time
    if idempotency_key:
        old = db.rows("SELECT * FROM audit.etl_runs WHERE idempotency_key = %s", [idempotency_key])
        if old:
            db.rollback()
            return {**old[0], "replayed": True}
    run_id, ts, start = str(uuid.uuid4()), now(), time.monotonic()
    counts, quarantined = {"files_seen": 0, "files_loaded": 0}, 0
    run = {"run_id": run_id, "idempotency_key": None if dry_run else idempotency_key, "mode": mode, "started_at": ts}
    try:
        venue_ids, venues = venue_index()
        for v in venues:
            db.execute("DELETE FROM staging.venues WHERE venue_id = %s", [v["venue_id"]])
            db.insert("staging.venues", v)
            load_sat(db, "venue_geo", hub(db, "venue", v["venue_id"], "venue_coordinates.csv", ts), "", v,
                     "venue_coordinates.csv", ts)
        alias = aliases()
        for path in sorted((LAKE / "raw" / "cricsheet").rglob("*.json")):
            counts["files_seen"] += 1
            body = path.read_bytes()
            digest, rel = hashlib.sha256(body).hexdigest(), path.relative_to(LAKE).as_posix()
            loaded = db.rows("SELECT content_hash FROM staging.matches WHERE match_id = %s", [path.stem])
            if mode != "full" and loaded and loaded[0]["content_hash"] == digest:
                continue
            try:
                parsed = parse_cricsheet(body.decode("utf-8"), path.stem)
            except (ParseError, UnicodeDecodeError) as exc:
                quarantined += 1
                db.insert("audit.quarantine_records", {"content_hash": digest, "run_id": run_id, "path": rel,
                                                       "reason": str(exc)[:500], "created_at": ts})
                log.warning(json.dumps({"event": "quarantine", "path": rel, "reason": str(exc)}))
                continue
            for p in parsed["players"]:
                p["player_id"] = alias.get(p["player_id"], p["player_id"])
            for d in parsed["deliveries"]:
                for k in ("batter_id", "bowler_id", "non_striker_id", "player_out_id"):
                    d[k] = alias.get(d[k], d[k])
            name = parsed["match"]["venue"]
            parsed["match"]["venue_id"] = venue_ids.get(slug(name), slug(name))
            db.insert("raw.files", {"content_hash": digest, "source": "cricsheet", "path": rel,
                                    "payload": body.decode("utf-8"), "load_dts": ts})
            load_match(db, parsed, digest, rel, ts)
            counts["files_loaded"] += 1
        rosters = load_rosters(db)
        for r in rosters:
            hp = hub(db, "player", r["player_id"], "rosters.csv", ts)
            load_sat(db, "player_profile", hp, str(r["effective_from"]), r, "rosters.csv", ts)
        for m in db.rows("""SELECT DISTINCT m.venue_id, m.match_date, v.lat, v.lon FROM staging.matches m
                            JOIN staging.venues v ON v.venue_id = m.venue_id WHERE v.lat IS NOT NULL"""):
            data = weather_api.fetch(m["lat"], m["lon"], str(m["match_date"]), offline)
            if data:
                db.execute("DELETE FROM staging.weather WHERE venue_id = %s AND match_date = %s", [m["venue_id"], m["match_date"]])
                db.insert("staging.weather", {"venue_id": m["venue_id"], "match_date": m["match_date"], **parse_weather(data)})
        counts.update(load_mart(db))
        checks = run_checks(db, run_id)
        failed = [c["check_name"] for c in checks if not c["passed"] and c["severity"] == "error"]
        run.update(status="failed_dq" if failed else "success", error=", ".join(failed) or None)
        if failed:
            raise RuntimeError("data quality checks failed: " + run["error"])
        run.update(duration_seconds=time.monotonic() - start, row_counts=json.dumps(counts), quarantine_count=quarantined)
        if dry_run:
            db.rollback()
            return {**run, "status": "dry_run"}
        db.insert("audit.etl_runs", run, ignore=False)
        db.commit()
        return run
    except Exception as exc:
        db.rollback()
        run.update(status=run.get("status") if run.get("status") == "failed_dq" else "failed", error=str(exc)[:1000],
                   idempotency_key=None, duration_seconds=time.monotonic() - start,
                   row_counts=json.dumps(counts), quarantine_count=quarantined)
        db.insert("audit.etl_runs", run, ignore=False)
        db.commit()
        log.exception("pipeline failed")
        return run


if __name__ == "__main__":
    import psycopg

    logging.basicConfig(level=logging.INFO, format="%(message)s")
    args = argparse.ArgumentParser()
    args.add_argument("--full", action="store_true")
    args.add_argument("--dry-run", action="store_true")
    args.add_argument("--offline", action="store_true")
    a = args.parse_args()
    with psycopg.connect(os.environ["DATABASE_URL"]) as conn:
        result = run_pipeline(Db(conn), "full" if a.full else "incremental", a.dry_run, a.offline)
    print(json.dumps(result, default=str))
    raise SystemExit(0 if result["status"] in ("success", "dry_run") else 1)
