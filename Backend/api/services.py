"""Decision-support logic. Pure functions, so every score is explainable and testable."""
from statistics import mean, pstdev

from etl.parsers import bowling_type

# metric: (worst, best). T20-calibrated heuristics.
BOUNDS = {"bat_avg": (10, 45), "strike_rate": (90, 180), "boundary_pct": (5, 30), "chase_sr": (90, 180),
          "pp_sr": (90, 180), "death_sr": (110, 220), "economy": (11, 5.5), "bowl_sr": (36, 12),
          "pp_economy": (11, 5.5), "middle_economy": (10, 5.5), "death_economy": (13, 7),
          "par_runs_delta": (-10, 15), "par_economy_delta": (2, -2)}

ROLES = {
    "chase_finisher": {"chase_sr": .4, "death_sr": .4, "bat_avg": .2},
    "top_order_anchor": {"bat_avg": .5, "strike_rate": .3, "par_runs_delta": .2},
    "powerplay_enforcer": {"pp_sr": .6, "boundary_pct": .4},
    "middle_overs_spinner": {"middle_economy": .6, "bowl_sr": .4},
    "death_bowler": {"death_economy": .7, "bowl_sr": .3},
    "condition_specialist": {"par_runs_delta": .5, "par_economy_delta": .5},
}
BOWLING = {"economy", "bowl_sr", "pp_economy", "middle_economy", "death_economy", "par_economy_delta"}


def _ratio(a, b, scale=1.0):
    return scale * a / b if b else None


def metrics(rows: list[dict]) -> dict:
    total = lambda k, source=rows: sum(r[k] or 0 for r in source)
    chase = [r for r in rows if r.get("is_chasing")]
    batted = [r for r in rows if r["balls"]]
    bowled = [r for r in rows if r["balls_bowled"]]
    avg = lambda k, source: mean([r[k] for r in source if r.get(k) is not None]) if any(r.get(k) is not None for r in source) else None
    return {
        "innings": len(batted), "bowling_innings": len(bowled), "runs": total("runs"), "balls": total("balls"),
        "wickets": total("wickets"), "balls_bowled": total("balls_bowled"),
        "bat_avg": _ratio(total("runs"), total("dismissed")), "strike_rate": _ratio(total("runs"), total("balls"), 100),
        "boundary_pct": _ratio(total("fours") + total("sixes"), total("balls"), 100),
        "chase_sr": _ratio(total("runs", chase), total("balls", chase), 100),
        "pp_sr": _ratio(total("pp_runs"), total("pp_balls"), 100),
        "death_sr": _ratio(total("death_runs"), total("death_balls"), 100),
        "economy": _ratio(total("runs_conceded"), total("balls_bowled"), 6),
        "bowl_sr": _ratio(total("balls_bowled"), total("wickets")),
        **{f"{p}_economy": _ratio(total(f"{p}_conceded"), total(f"{p}_bowled"), 6) for p in ("pp", "middle", "death")},
        "par_runs_delta": avg("par_runs_delta", batted), "par_economy_delta": avg("par_economy_delta", bowled),
    }


def role_fit(m: dict, role: str, weights: dict | None = None, min_balls: int = 60) -> dict:
    weights = weights or ROLES[role]
    if not weights or set(weights) - set(BOUNDS):
        raise ValueError(f"weights must use metrics from {sorted(BOUNDS)}")
    if any(w < 0 for w in weights.values()) or sum(weights.values()) <= 0:
        raise ValueError("weights must be non-negative and sum above zero")
    norm = sum(weights.values())
    breakdown, score = [], 0.0
    for name, weight in weights.items():
        value, (lo, hi) = m.get(name), BOUNDS[name]
        part = 0.0 if value is None else max(0.0, min(1.0, (value - lo) / (hi - lo))) * 100
        sample = m["balls_bowled"] if name in BOWLING else m["balls"]
        confidence = min(1.0, sample / min_balls) if min_balls else 1.0
        contribution = part * confidence * weight / norm
        score += contribution
        breakdown.append({"metric": name, "value": value, "normalised": round(part, 2), "weight": round(weight / norm, 4),
                          "confidence": round(confidence, 2), "contribution": round(contribution, 2)})
    return {"role": role, "score": round(score, 2), "breakdown": breakdown}


def form(rows: list[dict], last_n: int = 5, layoff_days: int = 90) -> dict:
    """rows carry 'full_date' (ISO) and are any order."""
    from datetime import date
    ordered = sorted(rows, key=lambda r: str(r["full_date"]))
    scores = [r["runs"] for r in ordered if r["batted"]][-last_n:]
    days = sorted({date.fromisoformat(str(r["full_date"])) for r in ordered})
    gap = (days[-1] - days[-2]).days if len(days) > 1 else 0
    avg = mean(scores) if scores else None
    return {"last_n_runs": scores, "moving_average": avg, "stdev": pstdev(scores) if len(scores) > 1 else None,
            "consistency_cv": pstdev(scores) / avg if len(scores) > 1 and avg else None,
            "returning_from_layoff": gap > layoff_days}  # a gap is not proof of injury


def evaluate_xi(players: list[dict]) -> dict:
    """players: id, name, role_tag, batting_hand, bowling_style."""
    if len(players) != 11 or len({p["id"] for p in players}) != 11:
        raise ValueError("an XI needs exactly 11 distinct players")
    role = lambda p: (p.get("role_tag") or "unknown").lower()
    keepers = sum("keeper" in role(p) or "wk" in role(p) for p in players)
    types = [bowling_type(p.get("bowling_style")) for p in players if "bat" not in role(p) and "keeper" not in role(p)]
    options = sum(t is not None for t in types)
    depth = sum(any(x in role(p) for x in ("bat", "all", "keeper")) for p in players)
    left = sum((p.get("batting_hand") or "").lower().startswith("left") for p in players)
    warnings = []
    if keepers < 1:
        warnings.append({"code": "no_wicketkeeper", "message": "No wicketkeeper in the XI"})
    if options < 5:
        warnings.append({"code": "bowling_short", "message": f"Only {options} bowling options; at least 5 needed"})
    elif options == 5:
        warnings.append({"code": "no_sixth_bowler", "message": "No 6th bowling option"})
    if depth < 6:
        warnings.append({"code": "thin_batting", "message": f"Only {depth} batting-capable players"})
    if "spin" not in types:
        warnings.append({"code": "no_spin", "message": "No spin option"})
    if types.count("pace") < 2:
        warnings.append({"code": "low_pace", "message": "Fewer than 2 pace options"})
    if left == 0:
        warnings.append({"code": "no_left_hander", "message": "No left-handed batter"})
    return {"keepers": keepers, "bowling_options": options, "pace": types.count("pace"), "spin": types.count("spin"),
            "batting_depth": depth, "left_handers": left, "right_handers": 11 - left, "warnings": warnings,
            "valid": keepers >= 1 and options >= 5}


def _penalty(warnings: list[dict]) -> int:
    critical = {"no_wicketkeeper", "bowling_short"}
    return sum(10 if w["code"] in critical else 1 for w in warnings)


def suggest_swaps(xi: list[dict], pool: list[dict], limit: int = 5) -> list[dict]:
    """Single swaps that reduce weighted warning severity; ties broken by condition-context score."""
    base = _penalty(evaluate_xi(xi)["warnings"])
    found = []
    for out in xi:
        for new in pool:
            if new["id"] in {p["id"] for p in xi}:
                continue
            trial = evaluate_xi([new if p["id"] == out["id"] else p for p in xi])
            fixed = base - _penalty(trial["warnings"])
            gain = new.get("score", 0) - out.get("score", 0)
            if fixed > 0:
                found.append({"out": out["name"], "in": new["name"], "severity_reduced": fixed, "score_gain": round(gain, 2)})
    return sorted(found, key=lambda s: (-s["severity_reduced"], -s["score_gain"], s["in"], s["out"]))[:limit]
