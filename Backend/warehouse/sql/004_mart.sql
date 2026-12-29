CREATE TABLE IF NOT EXISTS mart.dim_player (player_sk BIGSERIAL PRIMARY KEY, player_natural_id TEXT, full_name TEXT, batting_hand TEXT,
  bowling_style TEXT, role_tag TEXT, team_name TEXT, valid_from DATE, valid_to DATE, is_current INT, row_hash TEXT,
  UNIQUE (player_natural_id, valid_from));
CREATE TABLE IF NOT EXISTS mart.dim_team (team_sk BIGSERIAL PRIMARY KEY, team_name TEXT UNIQUE);
CREATE TABLE IF NOT EXISTS mart.dim_venue (venue_sk BIGSERIAL PRIMARY KEY, venue_natural_id TEXT UNIQUE, venue_name TEXT, city TEXT,
  country TEXT, lat REAL, lon REAL, pitch_archetype TEXT, historical_par_runs REAL, pace_wicket_share REAL, spin_wicket_share REAL);
CREATE TABLE IF NOT EXISTS mart.venue_format_par (venue_sk BIGINT, format TEXT, matches INT, par_runs REAL, run_rate REAL,
  chase_win_rate REAL, PRIMARY KEY (venue_sk, format));
CREATE TABLE IF NOT EXISTS mart.dim_condition (condition_sk BIGSERIAL PRIMARY KEY, weather_bucket TEXT, pitch_bucket TEXT,
  humidity_band TEXT, dew_risk_level TEXT, wet_ball_flag INT,
  UNIQUE (weather_bucket, pitch_bucket, humidity_band, dew_risk_level, wet_ball_flag));
CREATE TABLE IF NOT EXISTS mart.dim_match_context (context_sk BIGSERIAL PRIMARY KEY, format TEXT, innings_no INT, is_chasing INT,
  target_runs INT, match_stage TEXT, season TEXT, UNIQUE (format, innings_no, is_chasing, target_runs, match_stage, season));
CREATE TABLE IF NOT EXISTS mart.dim_date (date_sk INT PRIMARY KEY, full_date DATE, year INT, month INT, day INT, season TEXT);
CREATE TABLE IF NOT EXISTS mart.fact_ball_events (match_id TEXT, innings_no INT, over_no INT, ball_seq INT, date_sk INT, venue_sk BIGINT,
  condition_sk BIGINT, context_sk BIGINT, batter_sk BIGINT, bowler_sk BIGINT, phase TEXT, legal INT, runs_batter INT, runs_total INT,
  wides INT, noballs INT, bowler_runs INT, bowler_wicket INT, PRIMARY KEY (match_id, innings_no, over_no, ball_seq));
CREATE TABLE IF NOT EXISTS mart.fact_player_innings (match_id TEXT, innings_no INT, player_sk BIGINT, player_natural_id TEXT, team_sk BIGINT,
  date_sk INT, venue_sk BIGINT, condition_sk BIGINT, context_sk BIGINT, batted INT, runs INT, balls INT, fours INT, sixes INT, dots INT,
  dismissed INT, dismissal_type TEXT, balls_bowled INT, overs REAL, runs_conceded INT, wickets INT, maidens INT, wides INT, noballs INT,
  pp_runs INT, pp_balls INT, middle_runs INT, middle_balls INT, death_runs INT, death_balls INT,
  pp_conceded INT, pp_bowled INT, middle_conceded INT, middle_bowled INT, death_conceded INT, death_bowled INT,
  par_runs_delta REAL, par_economy_delta REAL, PRIMARY KEY (match_id, innings_no, player_natural_id));
CREATE TABLE IF NOT EXISTS mart.fact_match_conditions (match_id TEXT PRIMARY KEY, date_sk INT, venue_sk BIGINT, condition_sk BIGINT,
  temperature REAL, humidity REAL, precipitation REAL, rain REAL, wind_speed REAL, cloud_cover REAL, dew_point REAL, total_runs INT, total_wickets INT);
