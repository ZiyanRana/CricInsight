"""Staging -> conformed dimensions -> facts. Facts are fully rebuilt, so reruns are idempotent."""
from .common import ROOT, Db
from .parsers import bowling_type, condition, pitch_archetype
from .scd2_runner import run_scd2


def _key(db: Db, table: str, sk: str, natural: dict) -> int:
    db.insert(table, natural)
    where = " AND ".join(f"{c} = %s" for c in natural)
    return db.rows(f"SELECT {sk} FROM {table} WHERE {where}", list(natural.values()))[0][sk]


def _venues(db: Db):
    styles = {r["player_natural_id"]: bowling_type(r["bowling_style"]) for r in
              db.rows("SELECT player_natural_id, bowling_style FROM mart.dim_player WHERE is_current = 1")}
    matches = db.rows("SELECT * FROM staging.matches")
    deliveries = db.rows("SELECT match_id, innings_no, bowler_id, runs_total, legal, bowler_wicket "
                         "FROM staging.deliveries WHERE is_super_over = 0")
    by_match = {}
    for d in deliveries:
        by_match.setdefault(d["match_id"], []).append(d)
    db.execute("DELETE FROM mart.venue_format_par")
    for v in db.rows("SELECT * FROM staging.venues"):
        sk = _key(db, "mart.dim_venue", "venue_sk", {"venue_natural_id": v["venue_id"]})
        here = [m for m in matches if m["venue_id"] == v["venue_id"]]
        stats = {}
        for fmt in sorted({m["format"] for m in here}):
            games = [m for m in here if m["format"] == fmt]
            balls = [d for m in games for d in by_match.get(m["match_id"], [])]
            firsts = [sum(d["runs_total"] for d in by_match.get(m["match_id"], []) if d["innings_no"] == 1)
                      for m in games if not m["dls"]]
            legal = sum(d["legal"] for d in balls)
            decided = [m for m in games if m["winner"]]
            chases = [m for m in decided if any(
                d["innings_no"] == 2 for d in by_match.get(m["match_id"], []))]
            second = {r["match_id"]: r["batting_team"] for r in db.rows(
                "SELECT DISTINCT match_id, batting_team FROM staging.deliveries WHERE innings_no = 2 AND is_super_over = 0")}
            stats[fmt] = {
                "venue_sk": sk, "format": fmt, "matches": len(games),
                "par_runs": sum(firsts) / len(firsts) if firsts else None,
                "run_rate": 6 * sum(d["runs_total"] for d in balls) / legal if legal else None,
                "chase_win_rate": sum(m["winner"] == second.get(m["match_id"]) for m in chases) / len(chases) if chases else None}
            db.insert("mart.venue_format_par", stats[fmt])
        wickets = [styles.get(d["bowler_id"]) for m in here for d in by_match.get(m["match_id"], []) if d["bowler_wicket"]]
        known = [w for w in wickets if w]
        pace = known.count("pace") / len(known) if known else None
        spin = known.count("spin") / len(known) if known else None
        main = max(stats.values(), key=lambda s: s["matches"], default=None)
        values = {**{k: v[k] for k in ("venue_name", "city", "country", "lat", "lon")},
                  "pitch_archetype": pitch_archetype(main["run_rate"] or 0, pace, spin) if main else "balanced",
                  "historical_par_runs": main["par_runs"] if main else None,
                  "pace_wicket_share": pace, "spin_wicket_share": spin}
        db.execute(f"UPDATE mart.dim_venue SET {','.join(f'{c}=%s' for c in values)} WHERE venue_sk = %s",
                   [*values.values(), sk])


def load_mart(db: Db) -> dict:
    for table in ("fact_player_innings", "fact_ball_events", "fact_match_conditions"):
        db.execute(f"DELETE FROM mart.{table}")
    versions = run_scd2(db)
    _venues(db)
    db.execute("DROP TABLE IF EXISTS staging.match_keys")
    db.execute("DROP TABLE IF EXISTS staging.context_keys")
    db.execute("""CREATE TABLE staging.match_keys (match_id TEXT PRIMARY KEY, match_date DATE, format TEXT,
                  date_sk INT, venue_sk BIGINT, condition_sk BIGINT)""")
    db.execute("CREATE TABLE staging.context_keys (match_id TEXT, innings_no INT, context_sk BIGINT)")
    for m in db.rows("SELECT * FROM staging.matches ORDER BY match_date, match_id"):
        day = str(m["match_date"])
        date_sk = int(day.replace("-", ""))
        db.insert("mart.dim_date", {"date_sk": date_sk, "full_date": day, "year": int(day[:4]),
                                    "month": int(day[5:7]), "day": int(day[8:10]), "season": m["season"]})
        venue = db.rows("SELECT venue_sk, pitch_archetype FROM mart.dim_venue WHERE venue_natural_id = %s", [m["venue_id"]])[0]
        weather = db.rows("SELECT * FROM staging.weather WHERE venue_id = %s AND match_date = %s", [m["venue_id"], day])
        w = weather[0] if weather else {}
        csk = _key(db, "mart.dim_condition", "condition_sk", condition(w or None, venue["pitch_archetype"]))
        db.insert("staging.match_keys", {"match_id": m["match_id"], "match_date": day, "format": m["format"],
                                         "date_sk": date_sk, "venue_sk": venue["venue_sk"], "condition_sk": csk})
        innings = db.rows("""SELECT innings_no, MAX(target_runs) AS target FROM staging.deliveries
                             WHERE match_id = %s AND is_super_over = 0 GROUP BY innings_no""", [m["match_id"]])
        for i in innings:
            limited = m["format"] not in ("Test", "FC")
            chasing = int(i["innings_no"] == (2 if limited else 4))
            xsk = _key(db, "mart.dim_match_context", "context_sk", {
                "format": m["format"], "innings_no": i["innings_no"], "is_chasing": chasing,
                "target_runs": i["target"], "match_stage": m["stage"], "season": m["season"]})
            db.insert("staging.context_keys", {"match_id": m["match_id"], "innings_no": i["innings_no"], "context_sk": xsk})
        totals = db.rows("SELECT SUM(runs) AS r, SUM(wickets) AS w FROM staging.match_totals WHERE match_id = %s", [m["match_id"]])[0]
        db.insert("mart.fact_match_conditions", {
            "match_id": m["match_id"], "date_sk": date_sk, "venue_sk": venue["venue_sk"], "condition_sk": csk,
            **{k: w.get(k) for k in ("temperature", "humidity", "precipitation", "rain", "wind_speed", "cloud_cover", "dew_point")},
            "total_runs": totals["r"], "total_wickets": totals["w"]})
    for name in sorted({r["team"] for r in db.rows("SELECT DISTINCT team FROM staging.match_players")}):
        db.insert("mart.dim_team", {"team_name": name})
    db.script(ROOT / "etl" / "sql" / "project_mart.sql")
    count = lambda t: db.rows(f"SELECT COUNT(*) AS n FROM mart.{t}")[0]["n"]
    return {"dim_player_versions": versions, **{t: count(t) for t in
            ("fact_player_innings", "fact_ball_events", "fact_match_conditions")}}
