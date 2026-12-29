CREATE TABLE IF NOT EXISTS vault.hub_player (hk TEXT PRIMARY KEY, player_id TEXT UNIQUE, load_dts TIMESTAMPTZ, record_source TEXT);
CREATE TABLE IF NOT EXISTS vault.hub_match (hk TEXT PRIMARY KEY, match_id TEXT UNIQUE, load_dts TIMESTAMPTZ, record_source TEXT);
CREATE TABLE IF NOT EXISTS vault.hub_venue (hk TEXT PRIMARY KEY, venue_id TEXT UNIQUE, load_dts TIMESTAMPTZ, record_source TEXT);
CREATE TABLE IF NOT EXISTS vault.hub_team (hk TEXT PRIMARY KEY, team_id TEXT UNIQUE, load_dts TIMESTAMPTZ, record_source TEXT);
CREATE TABLE IF NOT EXISTS vault.link_player_match_participation (hk TEXT PRIMARY KEY, hk_player TEXT, hk_match TEXT, hk_team TEXT, load_dts TIMESTAMPTZ, record_source TEXT);
CREATE TABLE IF NOT EXISTS vault.link_match_venue (hk TEXT PRIMARY KEY, hk_match TEXT, hk_venue TEXT, load_dts TIMESTAMPTZ, record_source TEXT);
CREATE TABLE IF NOT EXISTS vault.link_match_teams (hk TEXT PRIMARY KEY, hk_match TEXT, hk_team TEXT, load_dts TIMESTAMPTZ, record_source TEXT);
CREATE TABLE IF NOT EXISTS vault.sat_player_profile (hk TEXT, sub_key TEXT, hash_diff TEXT, payload TEXT,
  load_dts TIMESTAMPTZ, load_end_dts TIMESTAMPTZ, record_source TEXT, PRIMARY KEY (hk, sub_key, load_dts));
CREATE TABLE IF NOT EXISTS vault.sat_match_details (hk TEXT, sub_key TEXT, hash_diff TEXT, payload TEXT,
  load_dts TIMESTAMPTZ, load_end_dts TIMESTAMPTZ, record_source TEXT, PRIMARY KEY (hk, sub_key, load_dts));
CREATE TABLE IF NOT EXISTS vault.sat_venue_geo (hk TEXT, sub_key TEXT, hash_diff TEXT, payload TEXT,
  load_dts TIMESTAMPTZ, load_end_dts TIMESTAMPTZ, record_source TEXT, PRIMARY KEY (hk, sub_key, load_dts));
CREATE TABLE IF NOT EXISTS vault.sat_delivery_metrics (hk TEXT, sub_key TEXT, hash_diff TEXT, payload TEXT,
  load_dts TIMESTAMPTZ, load_end_dts TIMESTAMPTZ, record_source TEXT, PRIMARY KEY (hk, sub_key, load_dts));
