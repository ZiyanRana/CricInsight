-- SCD Type 2 version builder. Half-open windows: valid_from <= d < valid_to.
-- Source: active rows of vault.sat_player_profile, staged into staging.roster_current.
-- Consecutive identical row_hash rows collapse (no-op); a change closes and reopens.
WITH flagged AS (
  SELECT r.*, LAG(row_hash) OVER (PARTITION BY player_id ORDER BY effective_from) AS prev_hash
  FROM staging.roster_current r
), changes AS (
  SELECT f.*, ROW_NUMBER() OVER (PARTITION BY player_id ORDER BY effective_from) AS rn
  FROM flagged f WHERE prev_hash IS NULL OR prev_hash <> row_hash
), opened AS (
  SELECT player_id, full_name, batting_hand, bowling_style, role_tag, team_name, row_hash,
         CASE WHEN rn = 1 THEN '1900-01-01' ELSE effective_from END AS valid_from
  FROM changes
)
SELECT player_id, full_name, batting_hand, bowling_style, role_tag, team_name, row_hash, valid_from,
       COALESCE(LEAD(valid_from) OVER (PARTITION BY player_id ORDER BY valid_from), '9999-12-31') AS valid_to,
       CASE WHEN LEAD(valid_from) OVER (PARTITION BY player_id ORDER BY valid_from) IS NULL THEN 1 ELSE 0 END AS is_current
FROM opened
