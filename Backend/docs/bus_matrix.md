# Kimball bus matrix

| Fact (grain) | date | player | team | venue | condition | context |
|---|---|---|---|---|---|---|
| fact_player_innings (player, match, innings) | X | X | X | X | X | X |
| fact_ball_events (delivery) | X | X (batter, bowler) | | X | X | X |
| fact_match_conditions (match) | X | | | X | X | |
