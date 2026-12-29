import hashlib
import json
import os
from datetime import datetime, timezone
from decimal import Decimal
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
LAKE = Path(os.getenv("LAKE_DIR", ROOT / "lake"))


def now() -> str:
    return datetime.now(timezone.utc).isoformat()


def hash_key(*parts) -> str:
    """Deterministic vault key: trimmed, upper-cased business keys joined by '||'."""
    return hashlib.sha256("||".join(str(p).strip().upper() for p in parts).encode()).hexdigest()


def hash_diff(payload: dict) -> str:
    return hashlib.sha256(json.dumps(payload, sort_keys=True, default=str).encode()).hexdigest()


class Db:
    """Thin adapter. PostgreSQL in the app; SQLite (schemas attached) in tests."""

    def __init__(self, conn, sqlite: bool = False):
        self.conn, self.sqlite = conn, sqlite

    def execute(self, sql: str, params=()):
        cur = self.conn.cursor()
        if self.sqlite:
            cur.execute(sql.replace("%s", "?"), tuple(params))
        else:
            cur.execute(sql, tuple(params) or None)
        return cur

    def rows(self, sql: str, params=()) -> list[dict]:
        cur = self.execute(sql, params)
        names = [c[0] for c in cur.description]
        return [{n: float(v) if isinstance(v, Decimal) else v for n, v in zip(names, r)} for r in cur.fetchall()]

    def insert(self, table: str, row: dict, ignore: bool = True):
        sql = f"INSERT INTO {table} ({','.join(row)}) VALUES ({','.join(['%s'] * len(row))})"
        self.execute(sql + (" ON CONFLICT DO NOTHING" if ignore else ""), list(row.values()))

    def script(self, path: Path):
        for stmt in path.read_text().split(";"):
            lines = [x for x in stmt.splitlines() if not x.strip().startswith("--")]
            sql = "\n".join(lines).strip()
            if not sql or (self.sqlite and sql.startswith("CREATE SCHEMA")):
                continue
            if self.sqlite:
                sql = sql.replace("BIGSERIAL PRIMARY KEY", "INTEGER PRIMARY KEY")
            self.execute(sql)

    def commit(self):
        self.conn.commit()

    def rollback(self):
        self.conn.rollback()


def apply_schema(db: Db):
    for path in sorted((ROOT / "warehouse" / "sql").glob("*.sql")):
        db.script(path)
