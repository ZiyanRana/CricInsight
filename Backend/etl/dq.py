"""Each check counts violating rows; 0 passes. Totals come straight from the source feed parse."""
from .common import Db

CHECKS = {
    "null_keys": ("error", "SELECT COUNT(*) AS n FROM mart.fact_player_innings WHERE player_sk IS NULL OR venue_sk IS NULL OR context_sk IS NULL"),
    "referential_integrity": ("error", """SELECT COUNT(*) AS n FROM mart.fact_player_innings f
        LEFT JOIN mart.dim_player p ON p.player_sk = f.player_sk WHERE p.player_sk IS NULL"""),
    "domain_batting": ("error", "SELECT COUNT(*) AS n FROM mart.fact_player_innings WHERE runs > balls * 8 OR runs < 0"),
    "domain_bowling": ("error", "SELECT COUNT(*) AS n FROM mart.fact_player_innings WHERE wickets > 10 OR runs_conceded < 0"),
    "ball_reconciliation": ("error", """SELECT COUNT(*) AS n FROM staging.match_totals t LEFT JOIN (
        SELECT match_id, innings_no, SUM(runs_total) AS runs, SUM(legal) AS balls FROM mart.fact_ball_events GROUP BY match_id, innings_no) f
        ON f.match_id = t.match_id AND f.innings_no = t.innings_no
        WHERE f.runs IS NULL OR f.runs <> t.runs OR f.balls <> t.legal_balls"""),
    "scorecard_reconciliation": ("error", """SELECT COUNT(*) AS n FROM (
        SELECT match_id, innings_no, SUM(runs) AS runs FROM mart.fact_player_innings GROUP BY match_id, innings_no) f
        JOIN (SELECT match_id, innings_no, SUM(runs_batter) AS runs FROM staging.deliveries WHERE is_super_over = 0
        GROUP BY match_id, innings_no) s ON s.match_id = f.match_id AND s.innings_no = f.innings_no WHERE s.runs <> f.runs"""),
    "scd2_one_current": ("error", """SELECT COUNT(*) AS n FROM (SELECT player_natural_id FROM mart.dim_player
        GROUP BY player_natural_id HAVING SUM(is_current) <> 1) x"""),
    "scd2_no_overlap": ("error", """SELECT COUNT(*) AS n FROM mart.dim_player a JOIN mart.dim_player b
        ON a.player_natural_id = b.player_natural_id AND a.valid_from < b.valid_from AND a.valid_to > b.valid_from"""),
}


def run_checks(db: Db, run_id: str) -> list[dict]:
    results = []
    for name, (severity, sql) in CHECKS.items():
        n = db.rows(sql)[0]["n"]
        results.append({"run_id": run_id, "check_name": name, "violations": n, "passed": int(n == 0), "severity": severity})
    latest = db.rows("SELECT MAX(match_date) AS d FROM staging.matches")[0]["d"]
    from datetime import date
    age = (date.today() - date.fromisoformat(str(latest))).days if latest else 9999
    results.append({"run_id": run_id, "check_name": "freshness_days", "violations": age, "passed": int(age <= 30), "severity": "warn"})
    for r in results:
        db.insert("audit.dq_results", r)
    return results
