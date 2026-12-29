import json
import shutil
import sqlite3

import pytest

from api import services
from etl import pipeline, seed_rosters, weather
from etl.common import LAKE, Db, hash_key
from etl.parsers import ParseError, condition, parse_cricsheet, phase

SAMPLE = (LAKE / "raw" / "cricsheet" / "sample_t20_001.json").read_text()


@pytest.fixture
def env(tmp_path, monkeypatch):
    lake = tmp_path / "lake"
    shutil.copytree(LAKE, lake)
    for module in (pipeline, seed_rosters, weather):
        monkeypatch.setattr(module, "LAKE", lake)
    conn = sqlite3.connect(":memory:")
    for schema in ("raw", "staging", "vault", "mart", "audit"):
        conn.execute(f"ATTACH ':memory:' AS {schema}")
    return Db(conn, sqlite=True), lake


def count(db, table):
    return db.rows(f"SELECT COUNT(*) AS n FROM {table}")[0]["n"]


def test_hash_key_is_deterministic():
    assert hash_key(" abc ", "x") == hash_key("ABC", "X")


def test_super_over_and_dls_and_bad_payload():
    doc = json.loads(SAMPLE)
    extra = {**doc["innings"][0], "super_over": True}
    doc["innings"].append(extra)
    doc["info"]["outcome"]["method"] = "D/L"
    parsed = parse_cricsheet(json.dumps(doc), "m")
    assert parsed["match"]["dls"] == 1 and len(parsed["totals"]) == 2
    with pytest.raises(ParseError):
        parse_cricsheet("{}", "bad")


def test_phases_and_weather_buckets():
    assert [phase("T20I", n) for n in (5, 6, 16)] == ["powerplay", "middle", "death"]
    assert condition({"temperature": 25, "rain": 3}, "balanced")["weather_bucket"] == "wet_rain"
    assert condition(None, "balanced")["weather_bucket"] == "unknown"


def test_end_to_end_reconciles_and_is_idempotent(env):
    db, _ = env
    first = pipeline.run_pipeline(db)
    assert first["status"] == "success", first["error"]
    tables = ["vault.hub_player", "vault.sat_delivery_metrics", "vault.sat_player_profile", "mart.dim_player",
              "mart.fact_player_innings", "mart.fact_ball_events"]
    before = {t: count(db, t) for t in tables}
    keys = db.rows("SELECT player_sk FROM mart.dim_player ORDER BY player_sk")
    assert pipeline.run_pipeline(db, mode="full")["status"] == "success"
    assert {t: count(db, t) for t in tables} == before
    assert db.rows("SELECT player_sk FROM mart.dim_player ORDER BY player_sk") == keys
    assert count(db, "audit.dq_results WHERE severity = 'error' AND passed = 0") == 0


def test_scd2_close_reopen_noop_and_point_in_time(env):
    db, lake = env
    pipeline.run_pipeline(db)
    query = "SELECT * FROM mart.dim_player WHERE player_natural_id = 'syn-n06' ORDER BY valid_from"
    old, new = db.rows(query)
    assert (old["role_tag"], new["role_tag"]) == ("all-rounder", "batter")
    assert old["valid_to"] == new["valid_from"] == "2026-01-01" and new["is_current"] == 1
    used = db.rows("SELECT player_sk FROM mart.fact_player_innings WHERE player_natural_id = 'syn-n06'")
    assert {r["player_sk"] for r in used} == {old["player_sk"]}
    with (lake / "raw" / "rosters.csv").open("a") as fh:
        fh.write("syn-n06,2026-06-01,N Player06,,left,right-arm fast,batter,Northland\n")
    pipeline.run_pipeline(db)
    assert len(db.rows(query)) == 2


def test_quarantine_dry_run_and_idempotency_key(env):
    db, lake = env
    (lake / "raw" / "cricsheet" / "broken.json").write_text("{not json")
    dry = pipeline.run_pipeline(db, dry_run=True)
    assert dry["status"] == "dry_run", dry["error"]
    assert count(db, "mart.fact_ball_events") == 0
    run = pipeline.run_pipeline(db, idempotency_key="k1")
    assert run["quarantine_count"] == 1 and count(db, "audit.quarantine_records") == 1
    assert pipeline.run_pipeline(db, idempotency_key="k1")["replayed"]


def test_corrected_feed_end_dates_vault_rows(env):
    db, lake = env
    pipeline.run_pipeline(db)
    path = lake / "raw" / "cricsheet" / "sample_t20_001.json"
    doc = json.loads(path.read_text())
    doc["innings"][1]["overs"][-1]["deliveries"].pop()
    path.write_text(json.dumps(doc))
    assert pipeline.run_pipeline(db)["status"] == "success"
    assert count(db, "vault.sat_delivery_metrics WHERE load_end_dts IS NOT NULL") >= 1


def make_xi(bowlers):
    return [{"id": i, "name": f"p{i}", "role_tag": "wicketkeeper" if i == 0 else "bowler" if i <= bowlers else "batter",
             "batting_hand": "left" if i == 1 else "right",
             "bowling_style": ("off break" if i == 1 else "fast") if 0 < i <= bowlers else None} for i in range(11)]


def test_role_fit_math():
    m = {"death_economy": 10, "bowl_sr": 12, "balls_bowled": 30, "balls": 0}
    result = services.role_fit(m, "death_bowler", min_balls=60)
    assert result["score"] == pytest.approx((50 * .7 + 100 * .3) * .5)
    with pytest.raises(ValueError):
        services.role_fit(m, "death_bowler", {"nope": 1})


def test_xi_gaps_and_swaps():
    short = make_xi(4)
    result = services.evaluate_xi(short)
    assert not result["valid"] and "bowling_short" in {w["code"] for w in result["warnings"]}
    pool = [{"id": 99, "name": "new", "role_tag": "bowler", "batting_hand": "right", "bowling_style": "fast"}]
    assert services.suggest_swaps(short, pool)[0]["in"] == "new"
    with pytest.raises(ValueError):
        services.evaluate_xi(short[:10])
