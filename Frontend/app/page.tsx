"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Info, Search } from "lucide-react";
import { Badge } from "@/components/Badge";
import { Modal } from "@/components/Modal";
import { PageHeader } from "@/components/PageHeader";
import { RoleFitChart } from "@/components/RoleFitChart";
import { Scd2Timeline } from "@/components/Scd2Timeline";
import { ScoreboardCard } from "@/components/ScoreboardCard";
import { SplitsPanel } from "@/components/SplitsPanel";
import {
  EmptyState,
  ErrorBanner,
  LedgerSkeleton,
} from "@/components/StateFeedback";
import {
  ApiError,
  type ConditionBucket,
  type CricketFormat,
  type EnrichedRankingRow,
  getPlayerScd2History,
  getPlayerSplits,
  getRoleFitRankings,
  type PlayerSplitsResponse,
  type RolePreset,
  type Scd2HistoryResponse,
} from "@/lib/cricinsight";
import { fmtInt, fmtLabel, fmtNum } from "@/lib/format";

const ROLE_PRESETS: { value: RolePreset; label: string; formula: string }[] = [
  {
    value: "chase_finisher",
    label: "Chase Finisher",
    formula: "40% Chase SR + 40% Death SR + 20% Batting Avg",
  },
  {
    value: "top_order_anchor",
    label: "Top-Order Anchor",
    formula: "50% Batting Avg + 30% Strike Rate + 20% Par Runs Δ",
  },
  {
    value: "powerplay_enforcer",
    label: "Powerplay Enforcer",
    formula: "60% Powerplay SR + 40% Boundary %",
  },
  {
    value: "middle_overs_spinner",
    label: "Middle Spinner",
    formula: "60% Middle Economy + 40% Bowling SR",
  },
  {
    value: "death_bowler",
    label: "Death Bowler",
    formula: "70% Death Economy + 30% Bowling SR",
  },
  {
    value: "condition_specialist",
    label: "Condition Specialist",
    formula: "50% Par Runs Δ + 50% Par Economy Δ",
  },
];

const FORMATS: { value: CricketFormat; label: string }[] = [
  { value: "T20I", label: "T20I" },
  { value: "Franchise", label: "Franchise T20" },
  { value: "ODI", label: "ODI" },
  { value: "ListA", label: "List A" },
  { value: "Test", label: "Test" },
];

const CONDITIONS: { value: ConditionBucket | ""; label: string }[] = [
  { value: "", label: "All Conditions" },
  { value: "dew", label: "Dew Evening" },
  { value: "wet", label: "Wet / Rain" },
  { value: "dry_humid", label: "Dry & Humid" },
  { value: "bouncy", label: "Bouncy Seam" },
  { value: "dead", label: "Flat / Dead" },
];

type SortKey =
  | "composite_score"
  | "innings_count"
  | "runs_score"
  | "strike_rate_score"
  | "wickets_score";

export default function RankingsPage() {
  const [role, setRole] = useState<RolePreset>("chase_finisher");
  const [format, setFormat] = useState<CricketFormat>("T20I");
  const [condition, setCondition] = useState<ConditionBucket | "">("");
  const [minBalls, setMinBalls] = useState<number>(6);
  const [searchQuery, setSearchQuery] = useState<string>("");

  const [rows, setRows] = useState<EnrichedRankingRow[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [sortKey, setSortKey] = useState<SortKey>("composite_score");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  const [selectedSk, setSelectedSk] = useState<number | null>(null);
  const [splits, setSplits] = useState<PlayerSplitsResponse | null>(null);
  const [scd2, setScd2] = useState<Scd2HistoryResponse | null>(null);
  const [dossierLoading, setDossierLoading] = useState<boolean>(false);

  const [dossierModalOpen, setDossierModalOpen] = useState<boolean>(false);
  const [formulaModalOpen, setFormulaModalOpen] = useState<boolean>(false);

  const loadRankings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getRoleFitRankings({
        role,
        format,
        condition: condition || null,
        min_balls: minBalls,
        limit: 30,
      });
      setRows(res.enriched);
      setSelectedSk((prev) => {
        if (prev && res.enriched.some((r) => r.player_sk === prev)) return prev;
        return res.enriched[0]?.player_sk ?? null;
      });
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Failed to load role-fit rankings."
      );
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [role, format, condition, minBalls]);

  useEffect(() => {
    void loadRankings();
  }, [loadRankings]);

  const selectedPlayer = useMemo(
    () => rows.find((r) => r.player_sk === selectedSk) ?? null,
    [rows, selectedSk]
  );

  useEffect(() => {
    if (!selectedPlayer) {
      setSplits(null);
      setScd2(null);
      return;
    }
    let active = true;
    const loadDossier = async () => {
      setDossierLoading(true);
      try {
        const [splitsRes, historyRes] = await Promise.all([
          getPlayerSplits(selectedPlayer.player_sk, format),
          getPlayerScd2History(selectedPlayer.player_natural_id),
        ]);
        if (active) {
          setSplits(splitsRes);
          setScd2(historyRes);
        }
      } catch {
        if (active) {
          setSplits(null);
          setScd2(null);
        }
      } finally {
        if (active) setDossierLoading(false);
      }
    };
    void loadDossier();
    return () => {
      active = false;
    };
  }, [selectedPlayer, format]);

  const sortedRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = q
      ? rows.filter(
          (r) =>
            r.full_name.toLowerCase().includes(q) ||
            r.player_natural_id.toLowerCase().includes(q) ||
            (r.team_name ?? "").toLowerCase().includes(q)
        )
      : rows;
    const copy = [...filtered];
    copy.sort((a, b) => {
      const valOf = (r: EnrichedRankingRow): number => {
        if (sortKey === "composite_score") return r.composite_score;
        if (sortKey === "innings_count") return r.innings_count;
        return r.scorecard[sortKey];
      };
      const diff = valOf(a) - valOf(b);
      return sortDir === "desc" ? -diff : diff;
    });
    return copy;
  }, [rows, searchQuery, sortKey, sortDir]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === "desc" ? "asc" : "desc"));
    } else {
      setSortKey(key);
      setSortDir("desc");
    }
  };

  const avgStrikeRate = useMemo(() => {
    const valid = rows.filter((r) => r.strike_rate !== null);
    if (!valid.length) return null;
    return (
      valid.reduce((sum, r) => sum + (r.strike_rate ?? 0), 0) / valid.length
    );
  }, [rows]);

  const renderSortIcon = (key: SortKey) => {
    if (sortKey !== key) return null;
    return sortDir === "desc" ? (
      <ArrowDown className="ml-1 inline h-3 w-3 text-[#0284C7]" />
    ) : (
      <ArrowUp className="ml-1 inline h-3 w-3 text-[#0284C7]" />
    );
  };

  return (
    <div>
      <PageHeader
        title="Role-Fit Rankings & Player Dossier"
        description="Composite selection scores normalised against format benchmarks, paired with situational splits and SCD Type 2 profile history."
        actions={
          <button
            type="button"
            onClick={() => setFormulaModalOpen(true)}
            className="focus-ring inline-flex items-center gap-1.5 rounded-[2px] border border-[#C7D2FE] bg-[#EEF2FF] px-3 py-2 text-xs font-semibold text-[#3730A3] transition-colors hover:bg-[#4F46E5] hover:text-white"
          >
            <Info className="h-3.5 w-3.5" />
            Scoring Formula
          </button>
        }
      />

      {/* Filter Ribbon */}
      <section
        aria-label="Ranking filters"
        className="panel-card animate-fade-up mb-6 flex flex-col gap-4 bg-[#F8FAFC] p-4 lg:flex-row lg:items-center lg:justify-between"
      >
        <div
          className="flex flex-wrap gap-1.5"
          role="group"
          aria-label="Role preset"
        >
          {ROLE_PRESETS.map((preset) => {
            const active = role === preset.value;
            return (
              <button
                key={preset.value}
                type="button"
                onClick={() => setRole(preset.value)}
                className={`focus-ring rounded-[2px] border px-3 py-1.5 text-xs font-semibold transition-all duration-150 ${
                  active
                    ? "border-[#0284C7] bg-[#0284C7] text-white shadow-xs"
                    : "border-[#CBD5E1] bg-white text-[#1E293B] hover:border-[#0EA5E9] hover:bg-[#F0F9FF] hover:text-[#0369A1]"
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <label className="relative flex items-center">
            <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[#0284C7]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter player or team…"
              className="focus-ring w-44 rounded-[2px] border border-[#CBD5E1] bg-white py-1.5 pr-2.5 pl-8 text-xs font-medium text-[#0F172A] placeholder:text-[#475569]"
            />
          </label>

          <label className="flex items-center gap-2">
            <span className="text-[10px] font-bold text-[#0369A1] uppercase">
              Format
            </span>
            <select
              value={format}
              onChange={(e) => setFormat(e.target.value as CricketFormat)}
              className="focus-ring rounded-[2px] border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0F172A]"
            >
              {FORMATS.map((f) => (
                <option key={f.value} value={f.value}>
                  {f.label}
                </option>
              ))}
            </select>
          </label>

          <label className="flex items-center gap-2">
            <span className="text-[10px] font-bold text-[#0369A1] uppercase">
              Condition
            </span>
            <select
              value={condition}
              onChange={(e) =>
                setCondition(e.target.value as ConditionBucket | "")
              }
              className="focus-ring rounded-[2px] border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0F172A]"
            >
              {CONDITIONS.map((c) => (
                <option key={c.label} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>

          <label className="flex items-center gap-2">
            <span className="text-[10px] font-bold text-[#0369A1] uppercase">
              Min Balls
            </span>
            <input
              type="number"
              min={0}
              max={240}
              step={6}
              value={minBalls}
              onChange={(e) =>
                setMinBalls(Math.max(0, Number(e.target.value) || 0))
              }
              className="focus-ring w-16 rounded-[2px] border border-[#CBD5E1] bg-white px-2 py-1.5 font-mono text-xs font-semibold text-[#0F172A] tabular-nums"
            />
          </label>
        </div>
      </section>

      {error ? (
        <div className="mb-6">
          <ErrorBanner message={error} onRetry={() => void loadRankings()} />
        </div>
      ) : null}

      {/* Scoreboard KPI Strip */}
      <section className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <ScoreboardCard
          label="Pool Size"
          value={loading ? "—" : fmtInt(rows.length)}
          detail={`${format} qualified players`}
          tone="azure"
        />
        <ScoreboardCard
          label="Top Composite Score"
          value={
            loading || !rows.length
              ? "—"
              : fmtNum(
                  Math.max(...rows.map((r) => r.composite_score)),
                  1
                )
          }
          detail={fmtLabel(role)}
          tone="emerald"
        />
        <ScoreboardCard
          label="Avg Strike Rate"
          value={loading ? "—" : fmtNum(avgStrikeRate, 1)}
          detail="Across ranked batting pool"
          tone="amber"
        />
        <ScoreboardCard
          label="Selected Innings"
          value={selectedPlayer ? fmtInt(selectedPlayer.innings_count) : "—"}
          detail={selectedPlayer ? selectedPlayer.full_name : "Select a player"}
          tone="indigo"
        />
      </section>

      {/* Main Split: Rankings Table + Composite Chart */}
      <section className="mb-6 grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="xl:col-span-7">
          {loading ? (
            <LedgerSkeleton rows={8} />
          ) : sortedRows.length === 0 ? (
            <EmptyState
              title="No matching players found"
              description="Try relaxing the search, condition filter, or lowering the minimum balls threshold for this format."
            />
          ) : (
            <div className="panel-card animate-fade-up-delay-1 overflow-hidden bg-white">
              <div className="flex items-center justify-between border-b border-[var(--border)] bg-[#F0F9FF] px-4 py-3">
                <h2 className="text-sm font-bold text-[#0F172A]">
                  Role-Fit Rankings ({sortedRows.length})
                </h2>
                <span className="text-[11px] font-semibold text-[#0369A1]">
                  Click any row to inspect dossier
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr>
                      <th className="data-header-cell px-3 py-2.5">Player</th>
                      <th className="data-header-cell px-2.5 py-2.5">Role</th>
                      <th className="data-header-cell px-2.5 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => toggleSort("composite_score")}
                          className="focus-ring uppercase hover:text-[#0284C7]"
                        >
                          Score{renderSortIcon("composite_score")}
                        </button>
                      </th>
                      <th className="data-header-cell px-2.5 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => toggleSort("innings_count")}
                          className="focus-ring uppercase hover:text-[#0284C7]"
                        >
                          Inns{renderSortIcon("innings_count")}
                        </button>
                      </th>
                      <th className="data-header-cell px-2.5 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => toggleSort("runs_score")}
                          className="focus-ring uppercase hover:text-[#0284C7]"
                        >
                          Runs{renderSortIcon("runs_score")}
                        </button>
                      </th>
                      <th className="data-header-cell px-2.5 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => toggleSort("strike_rate_score")}
                          className="focus-ring uppercase hover:text-[#0284C7]"
                        >
                          SR{renderSortIcon("strike_rate_score")}
                        </button>
                      </th>
                      <th className="data-header-cell px-2.5 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => toggleSort("wickets_score")}
                          className="focus-ring uppercase hover:text-[#0284C7]"
                        >
                          Wkts{renderSortIcon("wickets_score")}
                        </button>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {sortedRows.map((row) => {
                      const active = row.player_sk === selectedSk;
                      return (
                        <tr
                          key={row.player_sk}
                          onClick={() => setSelectedSk(row.player_sk)}
                          className={`cursor-pointer ${
                            active ? "data-row-selected" : "data-row"
                          }`}
                        >
                          <td className="px-3 py-2.5">
                            <div className="font-semibold text-[#0F172A]">
                              {row.full_name}
                            </div>
                            <div className="font-mono text-[10px] font-medium text-[#334155]">
                              {row.player_natural_id} · {fmtLabel(row.team_name)}
                            </div>
                          </td>
                          <td className="px-2.5 py-2.5">
                            <Badge variant={active ? "current" : "info"}>
                              {fmtLabel(row.role_tag)}
                            </Badge>
                          </td>
                          <td className="px-2.5 py-2.5 text-right font-mono font-bold text-[#059669] tabular-nums">
                            {fmtNum(row.composite_score, 1)}
                          </td>
                          <td className="px-2.5 py-2.5 text-right font-mono text-[#0F172A] tabular-nums">
                            {fmtInt(row.innings_count)}
                          </td>
                          <td className="px-2.5 py-2.5 text-right font-mono text-[#0F172A] tabular-nums">
                            {fmtInt(row.runs)}
                          </td>
                          <td className="px-2.5 py-2.5 text-right font-mono font-semibold text-[#0284C7] tabular-nums">
                            {fmtNum(row.strike_rate, 1)}
                          </td>
                          <td className="px-2.5 py-2.5 text-right font-mono font-semibold text-[#E11D48] tabular-nums">
                            {fmtInt(row.wickets)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        <div className="xl:col-span-5">
          <RoleFitChart
            player={selectedPlayer}
            onOpenDossier={() => setDossierModalOpen(true)}
          />
        </div>
      </section>

      {/* Lower Dossier: Situational Splits + SCD2 History */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="xl:col-span-7">
          <SplitsPanel splits={splits} loading={dossierLoading} />
        </div>
        <div className="xl:col-span-5">
          <Scd2Timeline history={scd2} loading={dossierLoading} />
        </div>
      </section>

      {/* Player Dossier Popup Modal */}
      <Modal
        open={dossierModalOpen && !!selectedPlayer}
        onClose={() => setDossierModalOpen(false)}
        title={
          selectedPlayer
            ? `${selectedPlayer.full_name} — Full Selection Dossier`
            : "Player Dossier"
        }
        subtitle={
          selectedPlayer
            ? `${fmtLabel(selectedPlayer.role_tag)} · ${fmtLabel(selectedPlayer.team_name)} · ${format} Context`
            : undefined
        }
        maxWidthClass="max-w-5xl"
      >
        {selectedPlayer ? (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <ScoreboardCard
                label="Composite Fit"
                value={fmtNum(selectedPlayer.composite_score, 1)}
                tone="emerald"
              />
              <ScoreboardCard
                label="Total Runs"
                value={fmtInt(selectedPlayer.runs)}
                detail={`${fmtInt(selectedPlayer.balls)} balls`}
                tone="azure"
              />
              <ScoreboardCard
                label="Strike Rate"
                value={fmtNum(selectedPlayer.strike_rate, 1)}
                tone="amber"
              />
              <ScoreboardCard
                label="Wickets / Econ"
                value={`${fmtInt(selectedPlayer.wickets)} / ${fmtNum(selectedPlayer.economy, 2)}`}
                tone="rose"
              />
            </div>
            <SplitsPanel splits={splits} loading={dossierLoading} />
            <Scd2Timeline history={scd2} loading={dossierLoading} />
          </div>
        ) : null}
      </Modal>

      {/* Scoring Formula Methodology Popup Modal */}
      <Modal
        open={formulaModalOpen}
        onClose={() => setFormulaModalOpen(false)}
        title="Role-Fit Scoring Methodology"
        subtitle="Sample-confidence weighted normalisation against T20-calibrated bounds"
        maxWidthClass="max-w-2xl"
      >
        <div className="space-y-3 text-xs">
          <p className="rounded-[3px] border border-[#BAE6FD] bg-[#F0F9FF] p-3 font-medium text-[#075985]">
            Each metric is normalised to a 0–100 scale and multiplied by a sample confidence factor{" "}
            <code className="font-mono font-bold">min(1.0, sample / min_balls)</code> before summing by preset weights.
          </p>
          <div className="space-y-2">
            {ROLE_PRESETS.map((p) => (
              <div
                key={p.value}
                className={`flex flex-col gap-1 rounded-[3px] border p-3 sm:flex-row sm:items-center sm:justify-between ${
                  role === p.value
                    ? "border-[#A7F3D0] bg-[#ECFDF5]"
                    : "border-[#E2E8F0] bg-white"
                }`}
              >
                <span className="font-bold text-[#0F172A]">{p.label}</span>
                <span className="font-mono text-[11px] font-medium text-[#3730A3]">
                  {p.formula}
                </span>
              </div>
            ))}
          </div>
        </div>
      </Modal>
    </div>
  );
}
