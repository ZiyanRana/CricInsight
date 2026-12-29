"""Roster, alias and venue CSV loading with deterministic entity resolution."""
import csv
import re

from .common import LAKE, Db


def slug(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")


def read_csv(path) -> list[dict]:
    if not path.exists():
        return []
    with path.open(newline="", encoding="utf-8") as fh:
        return [{k: (v or "").strip() for k, v in row.items()} for row in csv.DictReader(fh)]


def aliases() -> dict[str, str]:
    """player_aliases.csv: alias (id or 'name:x') -> canonical player_id."""
    return {r["alias"]: r["player_id"] for r in read_csv(LAKE / "raw" / "player_aliases.csv")}


def venue_index() -> tuple[dict[str, str], list[dict]]:
    index, venues = {}, []
    for r in read_csv(LAKE / "raw" / "venue_coordinates.csv"):
        for name in [r["venue_name"], *r.get("aliases", "").split("|")]:
            if name:
                index[slug(name)] = r["venue_id"]
        venues.append({k: r.get(k) or None for k in ("venue_id", "venue_name", "city", "country", "lat", "lon", "hemisphere")})
    return index, venues


def load_rosters(db: Db) -> list[dict]:
    lookup, out = aliases(), []
    for r in read_csv(LAKE / "raw" / "rosters.csv"):
        row = {"player_id": lookup.get(r["player_id"], r["player_id"]), "effective_from": r["effective_from"],
               **{k: r.get(k) or None for k in ("full_name", "dob", "batting_hand", "bowling_style", "role_tag", "team_name")}}
        db.execute("DELETE FROM staging.roster WHERE player_id = %s AND effective_from = %s",
                   [row["player_id"], row["effective_from"]])
        db.insert("staging.roster", row)
        out.append(row)
    return out
