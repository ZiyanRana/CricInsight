from .common import ROOT, Db, hash_diff

ATTRS = ("full_name", "batting_hand", "bowling_style", "role_tag", "team_name")


def run_scd2(db: Db) -> int:
    """Rebuild player versions from the vault. Surrogate keys stay stable on (id, valid_from)."""
    import json
    sats = db.rows("""SELECT h.player_id, s.sub_key, s.payload FROM vault.sat_player_profile s
                      JOIN vault.hub_player h ON h.hk = s.hk WHERE s.load_end_dts IS NULL""")
    real = {r["player_id"] for r in sats if r["sub_key"] != "inferred"}
    db.execute("DROP TABLE IF EXISTS staging.roster_current")
    db.execute("""CREATE TABLE staging.roster_current (player_id TEXT, effective_from DATE, full_name TEXT,
                  batting_hand TEXT, bowling_style TEXT, role_tag TEXT, team_name TEXT, row_hash TEXT)""")
    for r in sats:
        if r["sub_key"] == "inferred" and r["player_id"] in real:
            continue
        p = json.loads(r["payload"])
        attrs = {a: p.get(a) for a in ATTRS}
        db.insert("staging.roster_current", {
            "player_id": r["player_id"], "effective_from": "1900-01-01" if r["sub_key"] == "inferred" else r["sub_key"],
            **attrs, "row_hash": hash_diff(attrs)})
    versions = db.rows((ROOT / "etl" / "sql" / "scd2_dim_player.sql").read_text())
    wanted = {(v["player_id"], str(v["valid_from"])) for v in versions}
    for old in db.rows("SELECT player_sk, player_natural_id, valid_from FROM mart.dim_player"):
        if (old["player_natural_id"], str(old["valid_from"])) not in wanted:
            db.execute("DELETE FROM mart.dim_player WHERE player_sk = %s", [old["player_sk"]])
    for v in versions:
        v["player_natural_id"] = v.pop("player_id")
        updates = ",".join(f"{c}=excluded.{c}" for c in (*ATTRS, "row_hash", "valid_to", "is_current"))
        db.execute(f"INSERT INTO mart.dim_player ({','.join(v)}) VALUES ({','.join(['%s'] * len(v))}) "
                   f"ON CONFLICT (player_natural_id, valid_from) DO UPDATE SET {updates}", list(v.values()))
    return len(versions)
