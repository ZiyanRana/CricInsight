const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/+$/, "") || "/backend";

const API_KEY = process.env.NEXT_PUBLIC_API_KEY || "dev-analyst";

export class ApiError extends Error {
  status: number;
  code: string;
  requestId: string | null;

  constructor(
    message: string,
    status: number,
    code = "api_error",
    requestId: string | null = null
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.requestId = requestId;
  }
}

export type RolePreset =
  | "chase_finisher"
  | "top_order_anchor"
  | "powerplay_enforcer"
  | "middle_overs_spinner"
  | "death_bowler"
  | "condition_specialist";

export type CricketFormat = "T20I" | "Franchise" | "ODI" | "ListA" | "Test" | "FC";
export type ConditionBucket = "wet" | "dew" | "dry_humid" | "bouncy" | "dead";

export interface HealthStatus {
  status: string;
}

export interface PlayerRecord {
  player_sk: number;
  player_natural_id: string;
  full_name: string;
  batting_hand: string | null;
  bowling_style: string | null;
  role_tag: string | null;
  team_name: string | null;
  valid_from: string;
  valid_to: string;
  is_current: number;
  row_hash: string;
}

export interface PlayersListResponse {
  items: PlayerRecord[];
  total: number;
  limit: number;
  offset: number;
}

export interface RoleFitBreakdownItem {
  metric: string;
  value: number | null;
  normalised: number;
  weight: number;
  confidence: number;
  contribution: number;
}

export interface RoleFitRankingItem {
  player_sk: number;
  name: string;
  role: string;
  score: number;
  breakdown: RoleFitBreakdownItem[];
}

export interface RoleFitRequest {
  role: RolePreset;
  format?: CricketFormat;
  condition?: ConditionBucket | null;
  min_balls?: number;
  limit?: number;
  weights?: Record<string, number> | null;
}

export interface PlayerMetrics {
  innings: number;
  bowling_innings: number;
  runs: number;
  balls: number;
  wickets: number;
  balls_bowled: number;
  bat_avg: number | null;
  strike_rate: number | null;
  boundary_pct: number | null;
  chase_sr: number | null;
  pp_sr: number | null;
  death_sr: number | null;
  economy: number | null;
  bowl_sr: number | null;
  pp_economy: number | null;
  middle_economy: number | null;
  death_economy: number | null;
  par_runs_delta: number | null;
  par_economy_delta: number | null;
}

export interface PlayerForm {
  last_n_runs: number[];
  moving_average: number | null;
  stdev: number | null;
  consistency_cv: number | null;
  returning_from_layoff: boolean;
}

export interface PlayerProfileResponse {
  player: PlayerRecord;
  metrics: PlayerMetrics;
  form: PlayerForm;
  phase?: {
    name: string;
    strike_rate: number | null;
    economy: number | null;
  };
}

export interface PlayerSplitsResponse {
  player: PlayerRecord;
  innings_order: Record<string, PlayerMetrics>;
  required_rate_at_start: Record<string, PlayerMetrics>;
  home_away: Record<string, PlayerMetrics>;
  weather: Record<string, PlayerMetrics>;
  pitch: Record<string, PlayerMetrics>;
}

export interface EnrichedRankingRow {
  player_sk: number;
  player_natural_id: string;
  full_name: string;
  role_tag: string | null;
  batting_hand: string | null;
  bowling_style: string | null;
  team_name: string | null;
  composite_score: number;
  innings_count: number;
  runs: number;
  balls: number;
  strike_rate: number | null;
  wickets: number;
  economy: number | null;
  breakdown: RoleFitBreakdownItem[];
  scorecard: {
    runs_score: number;
    strike_rate_score: number;
    par_adjusted_score: number;
    wickets_score: number;
    economy_control_score: number;
  };
}

export interface VenueRecord {
  venue_sk: number;
  venue_natural_id: string;
  venue_name: string;
  city: string | null;
  country: string | null;
  lat: number | null;
  lon: number | null;
  pitch_archetype: string | null;
  historical_par_runs: number | null;
  pace_wicket_share: number | null;
  spin_wicket_share: number | null;
}

export interface VenueFormatPar {
  venue_sk: number;
  format: string;
  matches: number;
  par_runs: number | null;
  run_rate: number | null;
  chase_win_rate: number | null;
}

export interface VenueConditionCount {
  weather_bucket: string;
  matches: number;
}

export interface VenueProfileResponse {
  venue: VenueRecord;
  by_format: VenueFormatPar[];
  conditions: VenueConditionCount[];
}

export interface VenuesListResponse {
  items: VenueRecord[];
  limit: number;
  offset: number;
}

export interface XIWarning {
  code: string;
  message: string;
}

export interface XISwapSuggestion {
  out: string;
  in: string;
  severity_reduced: number;
  score_gain: number;
}

export interface XIPlayerSummary {
  player_sk: number;
  name: string;
  role: string | null;
  bowling: string | null;
  context_score: number;
}

export interface XIEvaluationRequest {
  player_sks: number[];
  squad_sks: number[];
  format: CricketFormat;
  venue_sk?: number | null;
  condition?: ConditionBucket | null;
  chase?: boolean | null;
}

export interface XIEvaluationResponse {
  keepers: number;
  bowling_options: number;
  pace: number;
  spin: number;
  batting_depth: number;
  left_handers: number;
  right_handers: number;
  warnings: XIWarning[];
  valid: boolean;
  swaps: XISwapSuggestion[];
  players: XIPlayerSummary[];
  phase_balance: {
    pp_sr: number | null;
    death_sr: number | null;
    pp_economy: number | null;
    middle_economy: number | null;
    death_economy: number | null;
  };
}

export interface RawBusMatrixResponse {
  dimensions: string[];
  facts: Record<string, string[]>;
  lineage: string[];
}

export interface BusMatrixRow {
  mart_table: string;
  grain: string;
  conformed_dimensions: string[];
  vault_sources: string[];
  scd_strategy: string;
}

export interface EtlRunRecord {
  run_id: string;
  idempotency_key: string | null;
  mode: string;
  status: string;
  started_at: string;
  duration_seconds: number | null;
  row_counts: Record<string, number>;
  quarantine_count: number;
  error: string | null;
}

export interface QuarantineRecord {
  content_hash: string;
  run_id: string;
  path: string;
  reason: string;
  created_at: string;
}

export interface EtlRunDetailResponse extends EtlRunRecord {
  quarantine: QuarantineRecord[];
}

export interface DqCheckRecord {
  run_id: string;
  check_name: string;
  violations: number;
  passed: number;
  severity: string;
}

export interface Scd2HistoryResponse {
  player_id: string;
  versions: PlayerRecord[];
}

async function request<T>(
  path: string,
  init?: RequestInit & { skipAuth?: boolean }
): Promise<T> {
  const headers = new Headers(init?.headers);
  if (!init?.skipAuth && !headers.has("X-API-Key")) {
    headers.set("X-API-Key", API_KEY);
  }
  if (init?.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers,
      cache: "no-store",
    });
  } catch (err) {
    const detail = err instanceof Error ? err.message : "Network error";
    throw new ApiError(
      `Cannot reach CricInsight API at ${API_BASE} (${detail}). Ensure uvicorn is running on port 8000.`,
      0,
      "network_error"
    );
  }

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    let code = `http_${res.status}`;
    let requestId: string | null = res.headers.get("X-Request-ID");
    try {
      const payload = (await res.json()) as {
        error?: { message?: unknown; code?: string; request_id?: string };
        detail?: unknown;
      };
      if (payload.error) {
        message =
          typeof payload.error.message === "string"
            ? payload.error.message
            : JSON.stringify(payload.error.message);
        code = payload.error.code || code;
        requestId = payload.error.request_id || requestId;
      } else if (payload.detail) {
        message =
          typeof payload.detail === "string"
            ? payload.detail
            : JSON.stringify(payload.detail);
      }
    } catch {
      // Keep default status message when body is not JSON
    }
    throw new ApiError(message, res.status, code, requestId);
  }

  return (await res.json()) as T;
}

export async function getHealth(): Promise<HealthStatus> {
  return request<HealthStatus>("/health", { skipAuth: true });
}

export async function getPlayers(
  q = "",
  limit = 200,
  offset = 0
): Promise<PlayersListResponse> {
  const params = new URLSearchParams({
    limit: String(limit),
    offset: String(offset),
  });
  if (q.trim()) params.set("q", q.trim());
  return request<PlayersListResponse>(`/api/v1/players?${params.toString()}`);
}

export async function getPlayerProfile(
  playerSk: number,
  options?: {
    format?: CricketFormat;
    chase?: boolean | null;
    condition?: ConditionBucket | null;
  }
): Promise<PlayerProfileResponse> {
  const params = new URLSearchParams();
  if (options?.format) params.set("format", options.format);
  if (options?.chase !== undefined && options?.chase !== null) {
    params.set("chase", String(options.chase));
  }
  if (options?.condition) params.set("condition", options.condition);
  const qs = params.toString();
  return request<PlayerProfileResponse>(
    `/api/v1/players/${playerSk}/profile${qs ? `?${qs}` : ""}`
  );
}

export async function getPlayerSplits(
  playerSk: number,
  format?: CricketFormat
): Promise<PlayerSplitsResponse> {
  const params = new URLSearchParams();
  if (format) params.set("format", format);
  const qs = params.toString();
  return request<PlayerSplitsResponse>(
    `/api/v1/players/${playerSk}/splits${qs ? `?${qs}` : ""}`
  );
}

function pickScore(
  items: RoleFitBreakdownItem[],
  keys: string[]
): number {
  const matches = items.filter((b) => keys.includes(b.metric));
  if (!matches.length) return 0;
  const total = matches.reduce((sum, item) => sum + item.normalised, 0);
  return Math.round((total / matches.length) * 10) / 10;
}

export async function getRoleFitRankings(
  body: RoleFitRequest,
  knownPlayers?: PlayerRecord[]
): Promise<{ items: RoleFitRankingItem[]; enriched: EnrichedRankingRow[] }> {
  const [rawRankings, playersRes] = await Promise.all([
    request<{ items: RoleFitRankingItem[] }>("/api/v1/rankings/role-fit", {
      method: "POST",
      body: JSON.stringify({
        role: body.role,
        format: body.format ?? "T20I",
        condition: body.condition ?? null,
        min_balls: body.min_balls ?? 12,
        limit: body.limit ?? 30,
        weights: body.weights ?? null,
      }),
    }),
    knownPlayers
      ? Promise.resolve({ items: knownPlayers })
      : getPlayers("", 200, 0),
  ]);

  const bySk = new Map<number, PlayerRecord>();
  for (const p of playersRes.items) {
    bySk.set(p.player_sk, p);
  }

  const profiles = await Promise.all(
    rawRankings.items.map(async (item) => {
      try {
        return await getPlayerProfile(item.player_sk, {
          format: body.format ?? "T20I",
          condition: body.condition ?? null,
        });
      } catch {
        return null;
      }
    })
  );

  const enriched: EnrichedRankingRow[] = rawRankings.items.map((item, idx) => {
    const p = bySk.get(item.player_sk);
    const prof = profiles[idx];
    const m = prof?.metrics;

    const runsScore =
      m?.bat_avg !== null && m?.bat_avg !== undefined
        ? Math.min(100, Math.max(0, ((m.bat_avg - 10) / 35) * 100))
        : pickScore(item.breakdown, ["bat_avg"]);
    const srScore =
      m?.strike_rate !== null && m?.strike_rate !== undefined
        ? Math.min(100, Math.max(0, ((m.strike_rate - 90) / 90) * 100))
        : pickScore(item.breakdown, ["strike_rate", "chase_sr", "pp_sr", "death_sr"]);
    const parScore =
      m?.par_runs_delta !== null && m?.par_runs_delta !== undefined
        ? Math.min(100, Math.max(0, ((m.par_runs_delta + 10) / 25) * 100))
        : pickScore(item.breakdown, ["par_runs_delta"]);
    const wktScore =
      m?.bowl_sr !== null && m?.bowl_sr !== undefined
        ? Math.min(100, Math.max(0, ((36 - m.bowl_sr) / 24) * 100))
        : pickScore(item.breakdown, ["bowl_sr"]);
    const econScore =
      m?.economy !== null && m?.economy !== undefined
        ? Math.min(100, Math.max(0, ((11 - m.economy) / 5.5) * 100))
        : pickScore(item.breakdown, [
            "economy",
            "pp_economy",
            "middle_economy",
            "death_economy",
            "par_economy_delta",
          ]);

    return {
      player_sk: item.player_sk,
      player_natural_id: p?.player_natural_id ?? String(item.player_sk),
      full_name: item.name,
      role_tag: p?.role_tag ?? null,
      batting_hand: p?.batting_hand ?? null,
      bowling_style: p?.bowling_style ?? null,
      team_name: p?.team_name ?? null,
      composite_score: item.score,
      innings_count: m ? Math.max(m.innings, m.bowling_innings) : 0,
      runs: m?.runs ?? 0,
      balls: m?.balls ?? 0,
      strike_rate: m?.strike_rate ?? null,
      wickets: m?.wickets ?? 0,
      economy: m?.economy ?? null,
      breakdown: item.breakdown,
      scorecard: {
        runs_score: Math.round(runsScore * 10) / 10,
        strike_rate_score: Math.round(srScore * 10) / 10,
        par_adjusted_score: Math.round(parScore * 10) / 10,
        wickets_score: Math.round(wktScore * 10) / 10,
        economy_control_score: Math.round(econScore * 10) / 10,
      },
    };
  });

  return { items: rawRankings.items, enriched };
}

export async function getVenues(): Promise<VenuesListResponse> {
  return request<VenuesListResponse>("/api/v1/venues?limit=100");
}

export async function getVenueProfile(
  venueSk: number
): Promise<VenueProfileResponse> {
  return request<VenueProfileResponse>(`/api/v1/venues/${venueSk}/profile`);
}

export async function evaluateXI(
  body: XIEvaluationRequest
): Promise<XIEvaluationResponse> {
  return request<XIEvaluationResponse>("/api/v1/xi/evaluate", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export async function getBusMatrix(): Promise<{
  raw: RawBusMatrixResponse;
  rows: BusMatrixRow[];
}> {
  const raw = await request<RawBusMatrixResponse>("/api/v1/dwbi/bus-matrix");

  const meta: Record<
    string,
    { grain: string; vault: string[]; scd: string }
  > = {
    fact_player_innings: {
      grain: "One row per player × match × innings",
      vault: ["hub_player", "hub_match", "hub_team", "link_player_match_participation", "sat_delivery_metrics"],
      scd: "Point-in-time SCD2 join on dim_player [valid_from, valid_to)",
    },
    fact_ball_events: {
      grain: "One row per legal or extra delivery",
      vault: ["hub_match", "hub_player", "sat_delivery_metrics"],
      scd: "Immutable grain; point-in-time batter/bowler SKs",
    },
    fact_match_conditions: {
      grain: "One row per match (weather & totals)",
      vault: ["hub_match", "hub_venue", "sat_match_details", "sat_venue_geo"],
      scd: "Type 1 overwrite on venue & weather match snapshot",
    },
  };

  const rows: BusMatrixRow[] = Object.entries(raw.facts).map(
    ([martTable, dims]) => ({
      mart_table: `mart.${martTable}`,
      grain: meta[martTable]?.grain ?? "Match-level aggregate",
      conformed_dimensions: dims,
      vault_sources: meta[martTable]?.vault ?? ["vault.*"],
      scd_strategy: meta[martTable]?.scd ?? "Conformed dimension join",
    })
  );

  return { raw, rows };
}

export async function getEtlRuns(
  limit = 25,
  offset = 0
): Promise<{ items: EtlRunRecord[] }> {
  return request<{ items: EtlRunRecord[] }>(
    `/api/v1/dwbi/runs?limit=${limit}&offset=${offset}`
  );
}

export async function getEtlRunDetail(
  runId: string
): Promise<EtlRunDetailResponse> {
  return request<EtlRunDetailResponse>(`/api/v1/dwbi/runs/${runId}`);
}

export async function getDqChecks(): Promise<{ items: DqCheckRecord[] }> {
  return request<{ items: DqCheckRecord[] }>("/api/v1/dwbi/dq-checks");
}

export async function getPlayerScd2History(
  playerNaturalId: string
): Promise<Scd2HistoryResponse> {
  return request<Scd2HistoryResponse>(
    `/api/v1/dwbi/scd2/players/${encodeURIComponent(playerNaturalId)}/history`
  );
}
