INSERT INTO mart.fact_ball_events
SELECT d.match_id, d.innings_no, d.over_no, d.ball_seq, mk.date_sk, mk.venue_sk, mk.condition_sk, cx.context_sk,
  bat.player_sk, bowl.player_sk, d.phase, d.legal, d.runs_batter, d.runs_total, d.wides, d.noballs, d.bowler_runs, d.bowler_wicket
FROM staging.deliveries d
JOIN staging.match_keys mk ON mk.match_id = d.match_id
JOIN staging.context_keys cx ON cx.match_id = d.match_id AND cx.innings_no = d.innings_no
JOIN mart.dim_player bat ON bat.player_natural_id = d.batter_id AND mk.match_date >= bat.valid_from AND mk.match_date < bat.valid_to
JOIN mart.dim_player bowl ON bowl.player_natural_id = d.bowler_id AND mk.match_date >= bowl.valid_from AND mk.match_date < bowl.valid_to
WHERE d.is_super_over = 0;

INSERT INTO mart.fact_player_innings
WITH innings AS (SELECT DISTINCT match_id, innings_no, batting_team FROM staging.deliveries WHERE is_super_over = 0),
bat AS (
  SELECT match_id, innings_no, batter_id AS pid, SUM(runs_batter) AS runs,
    SUM(CASE WHEN wides = 0 THEN 1 ELSE 0 END) AS balls,
    SUM(CASE WHEN runs_batter = 4 THEN 1 ELSE 0 END) AS fours, SUM(CASE WHEN runs_batter = 6 THEN 1 ELSE 0 END) AS sixes,
    SUM(CASE WHEN runs_batter = 0 AND wides = 0 THEN 1 ELSE 0 END) AS dots,
    SUM(CASE WHEN phase = 'powerplay' THEN runs_batter ELSE 0 END) AS pp_runs,
    SUM(CASE WHEN phase = 'powerplay' AND wides = 0 THEN 1 ELSE 0 END) AS pp_balls,
    SUM(CASE WHEN phase = 'middle' THEN runs_batter ELSE 0 END) AS middle_runs,
    SUM(CASE WHEN phase = 'middle' AND wides = 0 THEN 1 ELSE 0 END) AS middle_balls,
    SUM(CASE WHEN phase = 'death' THEN runs_batter ELSE 0 END) AS death_runs,
    SUM(CASE WHEN phase = 'death' AND wides = 0 THEN 1 ELSE 0 END) AS death_balls
  FROM staging.deliveries WHERE is_super_over = 0 GROUP BY match_id, innings_no, batter_id
), bowl AS (
  SELECT match_id, innings_no, bowler_id AS pid, SUM(legal) AS balls_bowled, SUM(bowler_runs) AS conceded,
    SUM(bowler_wicket) AS wickets, SUM(wides) AS wides, SUM(noballs) AS noballs,
    SUM(CASE WHEN phase = 'powerplay' THEN bowler_runs ELSE 0 END) AS pp_conceded,
    SUM(CASE WHEN phase = 'powerplay' THEN legal ELSE 0 END) AS pp_bowled,
    SUM(CASE WHEN phase = 'middle' THEN bowler_runs ELSE 0 END) AS middle_conceded,
    SUM(CASE WHEN phase = 'middle' THEN legal ELSE 0 END) AS middle_bowled,
    SUM(CASE WHEN phase = 'death' THEN bowler_runs ELSE 0 END) AS death_conceded,
    SUM(CASE WHEN phase = 'death' THEN legal ELSE 0 END) AS death_bowled
  FROM staging.deliveries WHERE is_super_over = 0 GROUP BY match_id, innings_no, bowler_id
), maiden AS (
  SELECT match_id, innings_no, pid, COUNT(*) AS maidens FROM (
    SELECT match_id, innings_no, over_no, MIN(bowler_id) AS pid FROM staging.deliveries WHERE is_super_over = 0
    GROUP BY match_id, innings_no, over_no
    HAVING SUM(legal) = 6 AND SUM(bowler_runs) = 0 AND COUNT(DISTINCT bowler_id) = 1) o
  GROUP BY match_id, innings_no, pid
), outs AS (
  SELECT match_id, innings_no, player_out_id AS pid, MAX(dismissal) AS dismissal FROM staging.deliveries
  WHERE is_super_over = 0 AND player_out_id IS NOT NULL GROUP BY match_id, innings_no, player_out_id
), batted AS (
  SELECT match_id, innings_no, batter_id AS pid FROM staging.deliveries WHERE is_super_over = 0
  UNION SELECT match_id, innings_no, non_striker_id FROM staging.deliveries WHERE is_super_over = 0
)
SELECT i.match_id, i.innings_no, p.player_sk, mp.player_id, t.team_sk, mk.date_sk, mk.venue_sk, mk.condition_sk, cx.context_sk,
  CASE WHEN x.pid IS NULL THEN 0 ELSE 1 END,
  COALESCE(b.runs,0), COALESCE(b.balls,0), COALESCE(b.fours,0), COALESCE(b.sixes,0), COALESCE(b.dots,0),
  CASE WHEN o.pid IS NULL THEN 0 ELSE 1 END, o.dismissal,
  COALESCE(w.balls_bowled,0), COALESCE(w.balls_bowled,0) / 6.0, COALESCE(w.conceded,0), COALESCE(w.wickets,0),
  COALESCE(m.maidens,0), COALESCE(w.wides,0), COALESCE(w.noballs,0),
  COALESCE(b.pp_runs,0), COALESCE(b.pp_balls,0), COALESCE(b.middle_runs,0), COALESCE(b.middle_balls,0),
  COALESCE(b.death_runs,0), COALESCE(b.death_balls,0),
  COALESCE(w.pp_conceded,0), COALESCE(w.pp_bowled,0), COALESCE(w.middle_conceded,0), COALESCE(w.middle_bowled,0),
  COALESCE(w.death_conceded,0), COALESCE(w.death_bowled,0),
  CASE WHEN b.balls > 0 THEN b.runs - b.balls * par.run_rate / 6.0 END,
  CASE WHEN w.balls_bowled > 0 THEN w.conceded * 6.0 / w.balls_bowled - par.run_rate END
FROM innings i
JOIN staging.match_players mp ON mp.match_id = i.match_id
JOIN staging.match_keys mk ON mk.match_id = i.match_id
JOIN staging.context_keys cx ON cx.match_id = i.match_id AND cx.innings_no = i.innings_no
JOIN mart.dim_player p ON p.player_natural_id = mp.player_id AND mk.match_date >= p.valid_from AND mk.match_date < p.valid_to
JOIN mart.dim_team t ON t.team_name = mp.team
LEFT JOIN mart.venue_format_par par ON par.venue_sk = mk.venue_sk AND par.format = mk.format
LEFT JOIN bat b ON b.match_id = i.match_id AND b.innings_no = i.innings_no AND b.pid = mp.player_id
LEFT JOIN bowl w ON w.match_id = i.match_id AND w.innings_no = i.innings_no AND w.pid = mp.player_id
LEFT JOIN maiden m ON m.match_id = i.match_id AND m.innings_no = i.innings_no AND m.pid = mp.player_id
LEFT JOIN outs o ON o.match_id = i.match_id AND o.innings_no = i.innings_no AND o.pid = mp.player_id
LEFT JOIN batted x ON x.match_id = i.match_id AND x.innings_no = i.innings_no AND x.pid = mp.player_id
WHERE (mp.team = i.batting_team AND x.pid IS NOT NULL) OR (mp.team <> i.batting_team);
