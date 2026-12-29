"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  RefreshCw,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Badge } from "@/components/Badge";
import { Modal } from "@/components/Modal";
import { PageHeader } from "@/components/PageHeader";
import { ScoreboardCard } from "@/components/ScoreboardCard";
import {
  EmptyState,
  ErrorBanner,
  LedgerSkeleton,
} from "@/components/StateFeedback";
import {
  ApiError,
  type ConditionBucket,
  type CricketFormat,
  evaluateXI,
  getPlayers,
  getVenues,
  type PlayerRecord,
  type VenueRecord,
  type XIEvaluationResponse,
} from "@/lib/cricinsight";
import { fmtInt, fmtLabel, fmtNum } from "@/lib/format";

const FORMATS: CricketFormat[] = ["T20I", "Franchise", "ODI", "ListA", "Test"];
const CONDITIONS: { value: ConditionBucket | ""; label: string }[] = [
  { value: "", label: "Any Condition" },
  { value: "dew", label: "Dew Evening" },
  { value: "wet", label: "Wet / Rain" },
  { value: "dry_humid", label: "Dry & Humid" },
  { value: "bouncy", label: "Bouncy Seam" },
  { value: "dead", label: "Flat / Dead" },
];

const ROLE_BAR_COLORS = ["#0EA5E9", "#10B981", "#6366F1", "#F59E0B"];

export default function XiBuilderPage() {
  const [squad, setSquad] = useState<PlayerRecord[]>([]);
  const [venues, setVenues] = useState<VenueRecord[]>([]);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);

  const [format, setFormat] = useState<CricketFormat>("T20I");
  const [condition, setCondition] = useState<ConditionBucket | "">("");
  const [venueSk, setVenueSk] = useState<number | "">("");
  const [chase, setChase] = useState<"" | "true" | "false">("");

  const [evaluation, setEvaluation] = useState<XIEvaluationResponse | null>(null);
  const [loadingSquad, setLoadingSquad] = useState<boolean>(true);
  const [evaluating, setEvaluating] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [briefOpen, setBriefOpen] = useState<boolean>(false);

  const loadSquad = useCallback(async () => {
    setLoadingSquad(true);
    setError(null);
    try {
      const [playersRes, venuesRes] = await Promise.all([
        getPlayers("", 200, 0),
        getVenues(),
      ]);
      setSquad(playersRes.items);
      setVenues(venuesRes.items);
      setSelectedIds((prev) =>
        prev.length > 0
          ? prev
          : playersRes.items.slice(0, 11).map((p) => p.player_sk)
      );
      if (venuesRes.items.length > 0) {
        setVenueSk((prev) =>
          prev === "" ? venuesRes.items[0].venue_sk : prev
        );
      }
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Failed to load squad pool."
      );
    } finally {
      setLoadingSquad(false);
    }
  }, []);

  useEffect(() => {
    void loadSquad();
  }, [loadSquad]);

  const runEvaluation = useCallback(
    async (xiIds: number[]) => {
      if (xiIds.length !== 11) {
        setError("Select exactly 11 players to evaluate a Playing XI.");
        return;
      }
      setEvaluating(true);
      setError(null);
      try {
        const benchIds = squad
          .map((p) => p.player_sk)
          .filter((id) => !xiIds.includes(id));
        const res = await evaluateXI({
          player_sks: xiIds,
          squad_sks: benchIds,
          format,
          venue_sk: venueSk === "" ? null : Number(venueSk),
          condition: condition || null,
          chase: chase === "" ? null : chase === "true",
        });
        setEvaluation(res);
      } catch (err) {
        setError(
          err instanceof ApiError ? err.message : "XI evaluation failed."
        );
      } finally {
        setEvaluating(false);
      }
    },
    [squad, format, venueSk, condition, chase]
  );

  const togglePlayer = (sk: number) => {
    setSelectedIds((prev) => {
      if (prev.includes(sk)) {
        return prev.filter((id) => id !== sk);
      }
      if (prev.length >= 11) return prev;
      return [...prev, sk];
    });
  };

  const applySwap = (outName: string, inName: string) => {
    const outPlayer = squad.find((p) => p.full_name === outName);
    const inPlayer = squad.find((p) => p.full_name === inName);
    if (!outPlayer || !inPlayer) return;
    const next = selectedIds
      .filter((id) => id !== outPlayer.player_sk)
      .concat(inPlayer.player_sk);
    setSelectedIds(next);
    void runEvaluation(next);
  };

  const roleChartData = useMemo(() => {
    const selected = squad.filter((p) => selectedIds.includes(p.player_sk));
    const counts = new Map<string, number>();
    for (const p of selected) {
      const r = fmtLabel(p.role_tag || "unknown");
      counts.set(r, (counts.get(r) ?? 0) + 1);
    }
    return Array.from(counts.entries()).map(([role, count]) => ({
      role,
      count,
    }));
  }, [squad, selectedIds]);

  const handData = useMemo(() => {
    if (evaluation) {
      return [
        {
          name: "Right-hand",
          value: evaluation.right_handers,
          color: "#0EA5E9",
        },
        {
          name: "Left-hand",
          value: evaluation.left_handers,
          color: "#F59E0B",
        },
      ];
    }
    const selected = squad.filter((p) => selectedIds.includes(p.player_sk));
    const left = selected.filter((p) =>
      (p.batting_hand || "").toLowerCase().startsWith("left")
    ).length;
    return [
      {
        name: "Right-hand",
        value: Math.max(0, selected.length - left),
        color: "#0EA5E9",
      },
      { name: "Left-hand", value: left, color: "#F59E0B" },
    ];
  }, [evaluation, squad, selectedIds]);

  return (
    <div>
      <PageHeader
        title="Playing XI Builder"
        description="Assemble an 11-player side, inspect phase and bowling balance, and apply condition-aware bench swaps."
        actions={
          evaluation ? (
            <button
              type="button"
              onClick={() => setBriefOpen(true)}
              className="focus-ring inline-flex items-center gap-1.5 rounded-[2px] border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-2 text-xs font-semibold text-[#065F46] transition-colors hover:bg-[#059669] hover:text-white"
            >
              <ClipboardList className="h-3.5 w-3.5" />
              Selector Brief
            </button>
          ) : null
        }
      />

      {/* Match Context Ribbon */}
      <section className="panel-card animate-fade-up mb-6 flex flex-wrap items-end justify-between gap-4 bg-[#F8FAFC] p-4">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <label className="flex flex-col gap-1">
            <span className="text-[10px] font-bold text-[#0369A1] uppercase">
              Format
            </span>
            <select
              value={format}
              onChange={(e) => setFormat(e.target.value as CricketFormat)}
              className="focus-ring rounded-[2px] border border-[#CBD5E1] bg-white px-2.5 py-1.5 font-semibold text-[#0F172A]"
            >
              {FORMATS.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[10px] font-bold text-[#0369A1] uppercase">
              Venue
            </span>
            <select
              value={venueSk}
              onChange={(e) =>
                setVenueSk(e.target.value === "" ? "" : Number(e.target.value))
              }
              className="focus-ring rounded-[2px] border border-[#CBD5E1] bg-white px-2.5 py-1.5 font-semibold text-[#0F172A]"
            >
              <option value="">All Venues</option>
              {venues.map((v) => (
                <option key={v.venue_sk} value={v.venue_sk}>
                  {v.venue_name}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[10px] font-bold text-[#0369A1] uppercase">
              Condition
            </span>
            <select
              value={condition}
              onChange={(e) =>
                setCondition(e.target.value as ConditionBucket | "")
              }
              className="focus-ring rounded-[2px] border border-[#CBD5E1] bg-white px-2.5 py-1.5 font-semibold text-[#0F172A]"
            >
              {CONDITIONS.map((c) => (
                <option key={c.label} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[10px] font-bold text-[#0369A1] uppercase">
              Innings
            </span>
            <select
              value={chase}
              onChange={(e) =>
                setChase(e.target.value as "" | "true" | "false")
              }
              className="focus-ring rounded-[2px] border border-[#CBD5E1] bg-white px-2.5 py-1.5 font-semibold text-[#0F172A]"
            >
              <option value="">Both</option>
              <option value="true">Chasing</option>
              <option value="false">Batting 1st</option>
            </select>
          </label>
        </div>

        <button
          type="button"
          disabled={evaluating || selectedIds.length !== 11}
          onClick={() => void runEvaluation(selectedIds)}
          className="focus-ring inline-flex items-center gap-2 rounded-[2px] border border-[#0284C7] bg-[#0284C7] px-4 py-2 text-xs font-bold text-white shadow-xs transition-all hover:bg-[#0369A1] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${evaluating ? "animate-spin" : ""}`}
          />
          Evaluate XI ({selectedIds.length}/11)
        </button>
      </section>

      {error ? (
        <div className="mb-6">
          <ErrorBanner message={error} />
        </div>
      ) : null}

      <section className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left: Squad Pool */}
        <div className="xl:col-span-7">
          {loadingSquad ? (
            <LedgerSkeleton rows={10} />
          ) : squad.length === 0 ? (
            <EmptyState
              title="No squad members found"
              description="Run the ETL pipeline to populate mart.dim_player before building an XI."
            />
          ) : (
            <div className="panel-card animate-fade-up-delay-1 overflow-hidden bg-white">
              <div className="flex items-center justify-between border-b border-[var(--border)] bg-[#F0F9FF] px-4 py-3">
                <span className="text-sm font-bold text-[#0F172A]">
                  Eligible Squad Pool
                </span>
                <span className="rounded-[2px] border border-[#A7F3D0] bg-[#ECFDF5] px-2.5 py-0.5 font-mono text-xs font-bold text-[#065F46] tabular-nums">
                  Selected: {selectedIds.length} / 11
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr>
                      <th className="data-header-cell px-3 py-2">Player</th>
                      <th className="data-header-cell px-2.5 py-2">Role</th>
                      <th className="data-header-cell px-2.5 py-2">Bat</th>
                      <th className="data-header-cell px-2.5 py-2">Bowl</th>
                      <th className="data-header-cell px-3 py-2 text-right">
                        Status
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {squad.map((p) => {
                      const inXi = selectedIds.includes(p.player_sk);
                      return (
                        <tr
                          key={p.player_sk}
                          onClick={() => togglePlayer(p.player_sk)}
                          className={`cursor-pointer ${
                            inXi ? "data-row-selected" : "data-row"
                          }`}
                        >
                          <td className="px-3 py-2.5">
                            <div className="font-semibold text-[#0F172A]">
                              {p.full_name}
                            </div>
                            <div className="font-mono text-[10px] font-medium text-[#334155]">
                              {fmtLabel(p.team_name)} · SK #{p.player_sk}
                            </div>
                          </td>
                          <td className="px-2.5 py-2.5 font-medium text-[#0F172A]">
                            {fmtLabel(p.role_tag)}
                          </td>
                          <td className="px-2.5 py-2.5 font-medium text-[#1E293B]">
                            {fmtLabel(p.batting_hand)}
                          </td>
                          <td className="px-2.5 py-2.5 font-medium text-[#1E293B]">
                            {fmtLabel(p.bowling_style)}
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            <Badge variant={inXi ? "inxi" : "bench"}>
                              {inXi ? "In XI" : "Bench"}
                            </Badge>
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

        {/* Right: Selection Report */}
        <div className="space-y-5 xl:col-span-5">
          <div className="grid grid-cols-3 gap-3">
            <ScoreboardCard
              label="Bowling Opts"
              value={evaluation ? fmtInt(evaluation.bowling_options) : "—"}
              detail={
                evaluation
                  ? `${evaluation.pace} pace · ${evaluation.spin} spin`
                  : "Evaluate XI"
              }
              tone={
                evaluation && evaluation.bowling_options < 5
                  ? "rose"
                  : "emerald"
              }
            />
            <ScoreboardCard
              label="Death SR"
              value={
                evaluation
                  ? fmtNum(evaluation.phase_balance.death_sr, 1)
                  : "—"
              }
              detail="Overs 16–20"
              tone="amber"
            />
            <ScoreboardCard
              label="Death Econ"
              value={
                evaluation
                  ? fmtNum(evaluation.phase_balance.death_economy, 2)
                  : "—"
              }
              detail="Runs per over"
              tone="azure"
            />
          </div>

          <div className="panel-card animate-fade-up-delay-1 grid grid-cols-1 gap-4 bg-white p-4 sm:grid-cols-2">
            <div>
              <h3 className="mb-2 text-[10px] font-bold tracking-wider text-[#0369A1] uppercase">
                Role Distribution
              </h3>
              <div className="h-[155px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={roleChartData}
                    layout="vertical"
                    margin={{ top: 4, right: 14, left: 6, bottom: 4 }}
                  >
                    <CartesianGrid
                      stroke="#E2E8F0"
                      strokeDasharray="3 3"
                      horizontal={false}
                    />
                    <XAxis
                      type="number"
                      allowDecimals={false}
                      tick={{ fill: "#1E293B", fontSize: 10 }}
                      axisLine={{ stroke: "#CBD5E1" }}
                      tickLine={false}
                    />
                    <YAxis
                      type="category"
                      dataKey="role"
                      width={86}
                      tick={{ fill: "#0F172A", fontSize: 11, fontWeight: 600 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#FFFFFF",
                        border: "1px solid #BAE6FD",
                        borderRadius: 3,
                        fontSize: 11,
                      }}
                    />
                    <Bar dataKey="count" barSize={16} radius={[0, 3, 3, 0]}>
                      {roleChartData.map((entry, i) => (
                        <Cell
                          key={entry.role}
                          fill={ROLE_BAR_COLORS[i % ROLE_BAR_COLORS.length]}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div>
              <h3 className="mb-2 text-[10px] font-bold tracking-wider text-[#0369A1] uppercase">
                Batting Hand Balance
              </h3>
              <div className="h-[150px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={handData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={34}
                      outerRadius={54}
                      paddingAngle={2}
                    >
                      {handData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#FFFFFF",
                        border: "1px solid #BAE6FD",
                        borderRadius: 3,
                        fontSize: 11,
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="flex justify-center gap-4 text-[11px] font-medium text-[#1E293B]">
                {handData.map((h) => (
                  <span key={h.name} className="inline-flex items-center gap-1.5">
                    <span
                      className="inline-block h-2.5 w-2.5 rounded-[1px]"
                      style={{ backgroundColor: h.color }}
                    />
                    {h.name}:{" "}
                    <strong className="font-mono text-[#0F172A]">
                      {h.value}
                    </strong>
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Warnings */}
          <div className="panel-card animate-fade-up-delay-2 overflow-hidden bg-white">
            <div className="flex items-center justify-between border-b border-[var(--border)] bg-[#FFFBEB] px-4 py-3">
              <h3 className="text-sm font-bold text-[#0F172A]">
                Balance Warnings
              </h3>
              {evaluation ? (
                <Badge variant={evaluation.valid ? "pass" : "fail"}>
                  {evaluation.valid ? "Valid XI" : "Incomplete"}
                </Badge>
              ) : null}
            </div>

            <div className="p-4">
              {!evaluation ? (
                <p className="text-xs font-medium text-[#1E293B]">
                  Click <strong>Evaluate XI (11/11)</strong> to run balance,
                  bowling depth, and handedness checks against the warehouse.
                </p>
              ) : evaluation.warnings.length === 0 ? (
                <div className="flex items-center gap-2 rounded-[3px] border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-2.5 text-xs font-semibold text-[#065F46]">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#059669]" />
                  No structural weaknesses detected for the selected match
                  context.
                </div>
              ) : (
                <div className="space-y-2">
                  {evaluation.warnings.map((w) => (
                    <div
                      key={w.code}
                      className="flex items-start gap-2.5 rounded-[3px] border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2 text-xs text-[#92400E]"
                    >
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#D97706]" />
                      <div>
                        <span className="font-semibold">{w.message}</span>
                        <span className="ml-2 font-mono text-[10px] font-semibold">
                          {w.code}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Bench Swaps */}
          <div className="panel-card animate-fade-up-delay-2 overflow-hidden bg-white">
            <div className="border-b border-[var(--border)] bg-[#ECFDF5] px-4 py-3">
              <h3 className="text-sm font-bold text-[#0F172A]">
                Suggested Bench Swaps
              </h3>
            </div>
            <div className="p-4">
              {!evaluation || evaluation.swaps.length === 0 ? (
                <p className="text-xs font-medium text-[#1E293B]">
                  {evaluation
                    ? "No single swap reduces warning severity for the current pool."
                    : "Evaluate an XI to generate ranked swap recommendations."}
                </p>
              ) : (
                <div className="space-y-2.5">
                  {evaluation.swaps.map((s) => (
                    <div
                      key={`${s.out}-${s.in}`}
                      className="rounded-[3px] border border-[#CBD5E1] bg-[#F8FAFC] p-3 text-xs transition-colors hover:border-[#0EA5E9] hover:bg-[#F0F9FF]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 font-semibold">
                          <span className="text-[#E11D48]">{s.out}</span>
                          <ArrowRight className="h-3.5 w-3.5 text-[#334155]" />
                          <span className="text-[#059669]">{s.in}</span>
                        </div>
                        <span className="font-mono text-[10px] font-semibold text-[#3730A3] tabular-nums">
                          −{s.severity_reduced} sev ·{" "}
                          {s.score_gain >= 0 ? "+" : ""}
                          {fmtNum(s.score_gain, 1)} score
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => applySwap(s.out, s.in)}
                        className="focus-ring mt-2.5 rounded-[2px] border border-[#6EE7B7] bg-[#ECFDF5] px-2.5 py-1 text-[11px] font-semibold text-[#065F46] transition-colors hover:bg-[#059669] hover:text-white"
                      >
                        Apply Swap &amp; Re-evaluate
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Selector Brief Popup Modal */}
      <Modal
        open={briefOpen && !!evaluation}
        onClose={() => setBriefOpen(false)}
        title="Selector Brief — Playing XI Summary"
        subtitle={`${format} · ${evaluation?.valid ? "Valid XI" : "Needs Adjustment"}`}
        maxWidthClass="max-w-2xl"
      >
        {evaluation ? (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-3">
              <ScoreboardCard
                label="Keepers"
                value={fmtInt(evaluation.keepers)}
                tone="azure"
              />
              <ScoreboardCard
                label="Batting Depth"
                value={fmtInt(evaluation.batting_depth)}
                tone="emerald"
              />
              <ScoreboardCard
                label="Bowling Options"
                value={fmtInt(evaluation.bowling_options)}
                tone="indigo"
              />
            </div>
            <div className="panel-card overflow-hidden bg-white">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr>
                    <th className="data-header-cell px-3 py-2">#</th>
                    <th className="data-header-cell px-3 py-2">Player</th>
                    <th className="data-header-cell px-3 py-2">Role</th>
                    <th className="data-header-cell px-3 py-2 text-right">
                      Context Score
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {evaluation.players.map((p, idx) => (
                    <tr key={p.player_sk} className="data-row">
                      <td className="px-3 py-2 font-mono font-semibold text-[#0369A1]">
                        {idx + 1}
                      </td>
                      <td className="px-3 py-2 font-semibold text-[#0F172A]">
                        {p.name}
                      </td>
                      <td className="px-3 py-2 text-[#1E293B]">
                        {fmtLabel(p.role)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono font-bold text-[#059669] tabular-nums">
                        {fmtNum(p.context_score, 1)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
