"""Pure parsers (no database): Cricsheet JSON, weather payloads, condition bucketing."""
import json
from statistics import mean

NOT_BOWLER = {"run out", "retired hurt", "retired out", "retired not out", "obstructing the field", "timed out", "handled the ball"}
NOT_OUT = {"retired hurt", "retired not out"}


class ParseError(ValueError):
    pass


def match_format(info: dict) -> str:
    kind, international = info["match_type"], info.get("team_type") == "international"
    if kind in ("T20", "IT20"):
        return "T20I" if international or kind == "IT20" else "Franchise"
    return {"Test": "Test", "ODI": "ODI", "ODM": "ListA", "MDM": "FC"}.get(kind, kind)


def phase(fmt: str, over_no: int) -> str:
    """Fixed boundaries; rain-shortened innings are not rescaled."""
    limits = {"T20I": (6, 16), "Franchise": (6, 16), "ODI": (10, 40), "ListA": (10, 40)}.get(fmt)
    if not limits:
        return "middle"
    return "powerplay" if over_no < limits[0] else "death" if over_no >= limits[1] else "middle"


def parse_cricsheet(text: str, match_id: str) -> dict:
    try:
        doc = json.loads(text)
        info = doc["info"]
        fmt = match_format(info)
        ids = info.get("registry", {}).get("people", {})
        pid = lambda name: ids.get(name, "name:" + name.strip().lower())
        team1, team2 = info["teams"]
        match = {
            "match_id": match_id, "format": fmt, "match_date": str(info["dates"][0]),
            "season": str(info.get("season", str(info["dates"][0])[:4])), "venue": info.get("venue", "Unknown"),
            "city": info.get("city", ""), "team1": team1, "team2": team2,
            "toss_winner": info.get("toss", {}).get("winner"), "toss_decision": info.get("toss", {}).get("decision"),
            "winner": info.get("outcome", {}).get("winner"), "stage": info.get("event", {}).get("stage", "league"),
            "overs_limit": info.get("overs", 0), "dls": int(info.get("outcome", {}).get("method") in ("D/L", "DLS")),
        }
        players = [{"match_id": match_id, "player_id": pid(n), "name": n, "team": t}
                   for t, names in info["players"].items() for n in names]
        deliveries, totals = [], []
        for number, innings in enumerate(doc["innings"], 1):
            sup = int(bool(innings.get("super_over")))
            target = innings.get("target", {}).get("runs", 0)
            total = {"match_id": match_id, "innings_no": number, "runs": 0, "wickets": 0, "legal_balls": 0}
            for over in innings.get("overs", []):
                for seq, ball in enumerate(over.get("deliveries", []), 1):
                    extras, runs = ball.get("extras", {}), ball["runs"]
                    wides, noballs = extras.get("wides", 0), extras.get("noballs", 0)
                    wickets = [w for w in ball.get("wickets", []) if w["kind"] not in NOT_OUT]
                    out = wickets[0] if wickets else None
                    legal = int(not wides and not noballs)
                    deliveries.append({
                        "match_id": match_id, "innings_no": number, "over_no": over["over"], "ball_seq": seq,
                        "batting_team": innings["team"], "batter_id": pid(ball["batter"]), "bowler_id": pid(ball["bowler"]),
                        "non_striker_id": pid(ball["non_striker"]), "runs_batter": runs["batter"], "runs_total": runs["total"],
                        "wides": wides, "noballs": noballs, "byes": extras.get("byes", 0), "legbyes": extras.get("legbyes", 0),
                        "legal": legal, "bowler_runs": runs["batter"] + wides + noballs,
                        "bowler_wicket": int(bool(out) and out["kind"] not in NOT_BOWLER),
                        "player_out_id": pid(out["player_out"]) if out else None, "dismissal": out["kind"] if out else None,
                        "is_super_over": sup, "phase": phase(fmt, over["over"]), "target_runs": target,
                    })
                    total["runs"] += runs["total"]
                    total["wickets"] += len(wickets)
                    total["legal_balls"] += legal
            if not sup:
                totals.append(total)
        if not deliveries:
            raise ParseError("no deliveries (abandoned or incomplete feed)")
        known = {p["player_id"] for p in players}
        for d in deliveries:
            if not {d["batter_id"], d["bowler_id"], d["non_striker_id"]} <= known:
                raise ParseError("delivery references a player missing from info.players (e.g. substitute)")
        return {"match": match, "players": players, "deliveries": deliveries, "totals": totals}
    except ParseError:
        raise
    except (KeyError, ValueError, TypeError, IndexError) as exc:
        raise ParseError(f"{type(exc).__name__}: {exc}") from exc


def parse_weather(payload: dict, hours=range(14, 23)) -> dict:
    """Aggregate Open-Meteo hourly data over assumed playing hours (local time)."""
    hourly = payload["hourly"]
    keep = [i for i, t in enumerate(hourly["time"]) if int(t[11:13]) in hours]

    def agg(name, fn=mean):
        values = [hourly[name][i] for i in keep if hourly[name][i] is not None]
        return float(fn(values)) if values else None

    return {"temperature": agg("temperature_2m"), "humidity": agg("relative_humidity_2m"),
            "precipitation": agg("precipitation", sum), "rain": agg("rain", sum),
            "wind_speed": agg("wind_speed_10m"), "cloud_cover": agg("cloud_cover"), "dew_point": agg("dew_point_2m")}


def condition(weather: dict | None, pitch_bucket: str) -> dict:
    """Rule order matters: rain, dew, humidity, cloud, heat. Thresholds are heuristics."""
    w = weather or {}
    temp, hum, rain = w.get("temperature"), w.get("humidity"), w.get("rain")
    dew, cloud = w.get("dew_point"), w.get("cloud_cover")
    spread = None if temp is None or dew is None else temp - dew
    dew_risk = "unknown" if spread is None else "high" if spread <= 4 else "medium" if spread <= 8 else "low"
    if not w or temp is None:
        bucket = "unknown"
    elif (rain or 0) >= 1:
        bucket = "wet_rain"
    elif dew_risk == "high":
        bucket = "dew_evening"
    elif (hum or 0) >= 65:
        bucket = "dry_humid"
    elif (cloud or 0) >= 60 and temp < 24:
        bucket = "overcast_cool"
    else:
        bucket = "clear_hot"
    band = "unknown" if hum is None else "high" if hum >= 70 else "medium" if hum >= 40 else "low"
    return {"weather_bucket": bucket, "pitch_bucket": pitch_bucket, "humidity_band": band,
            "dew_risk_level": dew_risk, "wet_ball_flag": int((rain or 0) >= 1 or dew_risk == "high")}


def pitch_archetype(run_rate: float, pace_share: float | None, spin_share: float | None) -> str:
    if spin_share is not None and spin_share >= 0.55:
        return "spin_friendly"
    if pace_share is not None and pace_share >= 0.7 and run_rate < 8.5:
        return "bouncy_seam"
    if run_rate >= 9:
        return "flat_dead"
    return "balanced"


def bowling_type(style: str | None) -> str | None:
    s = (style or "").lower()
    if any(x in s for x in ("spin", "break", "orthodox", "chinaman", "slow")):
        return "spin"
    return "pace" if any(x in s for x in ("fast", "medium", "pace", "seam")) else None
