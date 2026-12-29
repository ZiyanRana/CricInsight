import csv
import io
import json
import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, Response

from etl.common import Db, now
from etl.parsers import bowling_type

from .. import services
from ..db import get_db
from ..schemas import Bucket, Format, RoleFitRequest, ScenarioRequest, XIRequest
from ..security import require

router = APIRouter(prefix="/api/v1", dependencies=[Depends(require("viewer"))])
analyst = Depends(require("selector_analyst"))

CONDITIONS = {"wet": ("weather_bucket", "wet_rain"), "dew": ("weather_bucket", "dew_evening"),
              "dry_humid": ("weather_bucket", "dry_humid"), "bouncy": ("pitch_bucket", "bouncy_seam"),
              "dead": ("pitch_bucket", "flat_dead")}

FACTS = """SELECT f.*, c.is_chasing, c.format, c.target_runs, d.full_date, v.venue_sk, v.country, t.team_name AS side,
 k.weather_bucket, k.pitch_bucket
 FROM mart.fact_player_innings f
 JOIN mart.dim_match_context c ON c.context_sk = f.context_sk JOIN mart.dim_date d ON d.date_sk = f.date_sk
 JOIN mart.dim_venue v ON v.venue_sk = f.venue_sk JOIN mart.dim_team t ON t.team_sk = f.team_sk
 JOIN mart.dim_condition k ON k.condition_sk = f.condition_sk"""


def facts(db: Db, ids=None, format=None, chase=None, condition=None, venue_sk=None) -> list[dict]:
    where, params = ["1 = 1"], []
    if ids is not None:
        where.append(f"f.player_natural_id IN ({','.join(['%s'] * len(ids))})")
        params += ids
    for column, value in (("c.format", format), ("c.is_chasing", None if chase is None else int(chase)), ("v.venue_sk", venue_sk)):
        if value is not None:
            where.append(f"{column} = %s")
            params.append(value)
    if condition:
        column, value = CONDITIONS[condition]
        where.append(f"k.{column} = %s")
        params.append(value)
    return db.rows(f"{FACTS} WHERE {' AND '.join(where)} ORDER BY d.full_date, f.match_id", params)


def player(db: Db, sk: int) -> dict:
    found = db.rows("SELECT * FROM mart.dim_player WHERE player_sk = %s", [sk])
    if not found:
        raise HTTPException(404, "player not found")
    return found[0]


@router.get("/players")
def players(q: str = "", limit: int = Query(50, ge=1, le=200), offset: int = Query(0, ge=0), db: Db = Depends(get_db)):
    where, params = "is_current = 1", []
    if q:
        where += " AND LOWER(full_name) LIKE %s"
        params.append(f"%{q.lower()}%")
    total = db.rows(f"SELECT COUNT(*) AS n FROM mart.dim_player WHERE {where}", params)[0]["n"]
    items = db.rows(f"SELECT * FROM mart.dim_player WHERE {where} ORDER BY full_name, player_sk LIMIT %s OFFSET %s",
                    [*params, limit, offset])
    return {"items": items, "total": total, "limit": limit, "offset": offset}


@router.get("/players/{player_sk}/profile")
def profile(player_sk: int, format: Format | None = None, chase: bool | None = None, condition: Bucket | None = None,
            phase: str | None = Query(None, pattern="^(powerplay|middle|death)$"), window: int = Query(5, ge=1, le=50),
            db: Db = Depends(get_db)):
    p = player(db, player_sk)
    rows = facts(db, [p["player_natural_id"]], format, chase, condition)
    m = services.metrics(rows)
    out = {"player": p, "metrics": m, "form": services.form(rows, window)}
    if phase:
        key = "pp" if phase == "powerplay" else phase
        out["phase"] = {"name": phase, "strike_rate": services._ratio(sum(r[f"{key}_runs"] for r in rows), sum(r[f"{key}_balls"] for r in rows), 100),
                        "economy": m[f"{key}_economy"]}
    return out


@router.get("/players/{player_sk}/splits")
def splits(player_sk: int, format: Format | None = None, db: Db = Depends(get_db)):
    p = player(db, player_sk)
    rows = facts(db, [p["player_natural_id"]], format)

    def group(label):
        out = {}
        for r in rows:
            out.setdefault(label(r), []).append(r)
        return {k: services.metrics(v) for k, v in out.items()}

    def rate(r):
        overs = {"T20I": 20, "Franchise": 20, "ODI": 50, "ListA": 50}.get(r["format"])
        if not r["is_chasing"] or not overs or not r["target_runs"]:
            return "not_chasing"
        rr = r["target_runs"] / overs
        return "under_7" if rr < 7 else "7_to_9" if rr <= 9 else "over_9"

    return {"player": p, "innings_order": group(lambda r: "chasing" if r["is_chasing"] else "setting"),
            "required_rate_at_start": group(rate),
            "home_away": group(lambda r: "home" if r["side"] == r["country"] else "away_or_neutral"),
            "weather": group(lambda r: r["weather_bucket"]), "pitch": group(lambda r: r["pitch_bucket"])}


@router.get("/venues")
def venues(limit: int = Query(50, ge=1, le=200), offset: int = Query(0, ge=0), db: Db = Depends(get_db)):
    return {"items": db.rows("SELECT * FROM mart.dim_venue ORDER BY venue_name LIMIT %s OFFSET %s", [limit, offset]),
            "limit": limit, "offset": offset}


@router.get("/venues/{venue_sk}/profile")
def venue_profile(venue_sk: int, db: Db = Depends(get_db)):
    found = db.rows("SELECT * FROM mart.dim_venue WHERE venue_sk = %s", [venue_sk])
    if not found:
        raise HTTPException(404, "venue not found")
    return {"venue": found[0], "by_format": db.rows("SELECT * FROM mart.venue_format_par WHERE venue_sk = %s", [venue_sk]),
            "conditions": db.rows("""SELECT k.weather_bucket, COUNT(*) AS matches FROM mart.fact_match_conditions f
                JOIN mart.dim_condition k ON k.condition_sk = f.condition_sk WHERE f.venue_sk = %s GROUP BY k.weather_bucket""", [venue_sk])}


@router.get("/matchups")
def matchups(batter_sk: int | None = None, bowler_sk: int | None = None, db: Db = Depends(get_db)):
    if batter_sk is None and bowler_sk is None:
        raise HTTPException(422, "batter_sk or bowler_sk is required")
    where, params = ["1 = 1"], []
    for alias, sk in (("bat", batter_sk), ("bowl", bowler_sk)):
        if sk is not None:
            where.append(f"{alias}.player_natural_id = %s")
            params.append(player(db, sk)["player_natural_id"])
    rows = db.rows(f"""SELECT b.legal, b.wides, b.runs_batter, b.bowler_runs, b.bowler_wicket, bat.batting_hand,
        bowl.bowling_style, bat.full_name AS batter, bowl.full_name AS bowler FROM mart.fact_ball_events b
        JOIN mart.dim_player bat ON bat.player_sk = b.batter_sk JOIN mart.dim_player bowl ON bowl.player_sk = b.bowler_sk
        WHERE {' AND '.join(where)}""", params)

    def group(key):
        out = {}
        for r in rows:
            g = out.setdefault(r[key] or "unknown", {"balls": 0, "runs": 0, "wickets": 0})
            g["balls"] += 0 if r["wides"] else 1
            g["runs"] += r["runs_batter"]
            g["wickets"] += r["bowler_wicket"]
        for g in out.values():
            g["strike_rate"] = services._ratio(g["runs"], g["balls"], 100)
        return out

    if batter_sk is not None:
        return {"by_bowling_style": group("bowling_style"), "by_bowler": group("bowler")}
    return {"by_batting_hand": group("batting_hand"), "by_batter": group("batter")}


def scored(db: Db, people: list[dict], role: str, format: str, condition=None, weights=None, min_balls=60, **filters):
    ids = [p["player_natural_id"] for p in people]
    by_id = {}
    for r in facts(db, ids, format, condition=condition, **filters) if ids else []:
        by_id.setdefault(r["player_natural_id"], []).append(r)
    return [(p, services.role_fit(services.metrics(by_id.get(p["player_natural_id"], [])), role, weights, min_balls)) for p in people]


@router.post("/rankings/role-fit", dependencies=[analyst])
def rankings(body: RoleFitRequest, db: Db = Depends(get_db)):
    people = db.rows("SELECT * FROM mart.dim_player WHERE is_current = 1")
    try:
        results = scored(db, people, body.role, body.format, body.condition, body.weights, body.min_balls)
    except ValueError as exc:
        raise HTTPException(422, str(exc))
    results.sort(key=lambda x: (-x[1]["score"], x[0]["player_natural_id"]))
    return {"items": [{"player_sk": p["player_sk"], "name": p["full_name"], **s} for p, s in results[:body.limit]]}


def evaluate(body: XIRequest, db: Db) -> dict:
    def squad(sks):
        out = []
        people = [player(db, sk) for sk in sks]
        context = {"chase": body.chase, "venue_sk": body.venue_sk}
        for p, s in scored(db, people, "condition_specialist", body.format, body.condition, **context):
            out.append({**p, "id": p["player_natural_id"], "name": p["full_name"], "score": s["score"]})
        return out

    xi = squad(body.player_sks)
    try:
        result = services.evaluate_xi(xi)
    except ValueError as exc:
        raise HTTPException(422, str(exc))
    result["swaps"] = services.suggest_swaps(xi, squad(body.squad_sks))
    result["players"] = [{"player_sk": p["player_sk"], "name": p["name"], "role": p["role_tag"],
                          "bowling": bowling_type(p["bowling_style"]), "context_score": p["score"]} for p in xi]
    phases = services.metrics(facts(db, [p["id"] for p in xi], body.format, body.chase, body.condition, body.venue_sk))
    result["phase_balance"] = {k: phases[k] for k in ("pp_sr", "death_sr", "pp_economy", "middle_economy", "death_economy")}
    return result


@router.post("/xi/evaluate", dependencies=[analyst])
def xi_evaluate(body: XIRequest, db: Db = Depends(get_db)):
    return evaluate(body, db)


@router.post("/xi/scenarios", status_code=201, dependencies=[analyst])
def xi_save(body: ScenarioRequest, db: Db = Depends(get_db)):
    result, sid = evaluate(body, db), str(uuid.uuid4())
    db.insert("audit.xi_scenarios", {"id": sid, "name": body.name, "payload": body.model_dump_json(),
                                     "result": json.dumps(result, default=str), "created_at": now()}, ignore=False)
    db.commit()
    return {"id": sid, "name": body.name, "result": result}


def scenario(db: Db, sid: str) -> dict:
    found = db.rows("SELECT * FROM audit.xi_scenarios WHERE id = %s", [sid])
    if not found:
        raise HTTPException(404, "scenario not found")
    row = found[0]
    return {**row, "payload": json.loads(row["payload"]), "result": json.loads(row["result"])}


@router.get("/xi/scenarios/{sid}")
def xi_get(sid: str, db: Db = Depends(get_db)):
    return scenario(db, sid)


@router.get("/exports/selector-brief")
def brief(scenario_id: str, format: str = Query("json", pattern="^(json|csv|markdown)$"), db: Db = Depends(get_db)):
    data = scenario(db, scenario_id)
    result = data["result"]
    if format == "json":
        return data
    safe = lambda v: "'" + v if isinstance(v, str) and v[:1] in "=+-@" else v  # CSV formula injection
    if format == "csv":
        buffer = io.StringIO()
        writer = csv.DictWriter(buffer, fieldnames=list(result["players"][0]))
        writer.writeheader()
        writer.writerows({k: safe(v) for k, v in p.items()} for p in result["players"])
        return Response(buffer.getvalue(), media_type="text/csv",
                        headers={"Content-Disposition": "attachment; filename=selector-brief.csv"})
    lines = [f"# Selector brief: {data['name']}", "", "## XI",
             *[f"{i}. {p['name']} ({p['role']})" for i, p in enumerate(result["players"], 1)],
             "", "## Warnings", *([f"- {w['message']}" for w in result["warnings"]] or ["- None"])]
    return Response("\n".join(lines), media_type="text/markdown")
