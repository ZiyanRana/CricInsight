CREATE TABLE IF NOT EXISTS audit.etl_runs (run_id TEXT PRIMARY KEY, idempotency_key TEXT UNIQUE, mode TEXT, status TEXT,
  started_at TIMESTAMPTZ, duration_seconds REAL, row_counts TEXT, quarantine_count INT, error TEXT);
CREATE TABLE IF NOT EXISTS audit.quarantine_records (content_hash TEXT PRIMARY KEY, run_id TEXT, path TEXT, reason TEXT, created_at TIMESTAMPTZ);
CREATE TABLE IF NOT EXISTS audit.dq_results (run_id TEXT, check_name TEXT, violations INT, passed INT, severity TEXT, PRIMARY KEY (run_id, check_name));
CREATE TABLE IF NOT EXISTS audit.xi_scenarios (id TEXT PRIMARY KEY, name TEXT, payload TEXT, result TEXT, created_at TIMESTAMPTZ);
