CREATE TABLE IF NOT EXISTS raw.files (content_hash TEXT PRIMARY KEY, source TEXT, path TEXT, payload TEXT, load_dts TIMESTAMPTZ);
CREATE TABLE IF NOT EXISTS staging.matches (match_id TEXT PRIMARY KEY, format TEXT, match_date DATE, season TEXT, venue_id TEXT,
  team1 TEXT, team2 TEXT, toss_winner TEXT, toss_decision TEXT, winner TEXT, stage TEXT, overs_limit INT, dls INT, content_hash TEXT);
CREATE TABLE IF NOT EXISTS staging.match_players (match_id TEXT, player_id TEXT, name TEXT, team TEXT, PRIMARY KEY (match_id, player_id));
CREATE TABLE IF NOT EXISTS staging.match_totals (match_id TEXT, innings_no INT, runs INT, wickets INT, legal_balls INT, PRIMARY KEY (match_id, innings_no));
CREATE TABLE IF NOT EXISTS staging.deliveries (match_id TEXT, innings_no INT, over_no INT, ball_seq INT, batting_team TEXT,
  batter_id TEXT, bowler_id TEXT, non_striker_id TEXT, runs_batter INT, runs_total INT, wides INT, noballs INT, byes INT, legbyes INT,
  legal INT, bowler_runs INT, bowler_wicket INT, player_out_id TEXT, dismissal TEXT, is_super_over INT, phase TEXT, target_runs INT,
  PRIMARY KEY (match_id, innings_no, over_no, ball_seq));
CREATE TABLE IF NOT EXISTS staging.roster (player_id TEXT, effective_from DATE, full_name TEXT, dob TEXT, batting_hand TEXT,
  bowling_style TEXT, role_tag TEXT, team_name TEXT, PRIMARY KEY (player_id, effective_from));
CREATE TABLE IF NOT EXISTS staging.venues (venue_id TEXT PRIMARY KEY, venue_name TEXT, city TEXT, country TEXT, lat REAL, lon REAL, hemisphere TEXT);
CREATE TABLE IF NOT EXISTS staging.weather (venue_id TEXT, match_date DATE, temperature REAL, humidity REAL, precipitation REAL,
  rain REAL, wind_speed REAL, cloud_cover REAL, dew_point REAL, PRIMARY KEY (venue_id, match_date));
