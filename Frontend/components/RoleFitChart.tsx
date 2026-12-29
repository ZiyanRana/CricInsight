"use client";

import { Expand } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { EnrichedRankingRow } from "@/lib/cricinsight";
import { fmtLabel, fmtNum, fmtPct } from "@/lib/format";

const BAR_COLORS = ["#0EA5E9", "#10B981", "#6366F1", "#F59E0B", "#F43F5E"];

export function RoleFitChart({
  player,
  onOpenDossier,
}: {
  player: EnrichedRankingRow | null;
  onOpenDossier?: () => void;
}) {
  if (!player) {
    return (
      <div className="panel-card flex h-full min-h-[320px] items-center justify-center bg-[#F8FAFC] p-6 text-center text-sm font-medium text-[#1E293B]">
        Select a player row from the table to inspect their composite role-fit breakdown.
      </div>
    );
  }

  const scorecardData = [
    { label: "Runs", score: player.scorecard.runs_score },
    { label: "Strike Rate", score: player.scorecard.strike_rate_score },
    { label: "Par Delta", score: player.scorecard.par_adjusted_score },
    { label: "Wickets", score: player.scorecard.wickets_score },
    { label: "Economy", score: player.scorecard.economy_control_score },
  ];

  return (
    <div className="panel-card animate-fade-up-delay-1 flex h-full flex-col overflow-hidden bg-white">
      <div className="flex items-start justify-between gap-3 border-b border-[var(--border)] bg-[#F0F9FF] px-5 py-3.5">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-[#0F172A]">
            {player.full_name}
          </h2>
          <p className="mt-0.5 text-xs font-semibold text-[#0369A1]">
            {fmtLabel(player.role_tag)} · {fmtLabel(player.team_name)} ·{" "}
            {fmtLabel(player.batting_hand) || "—"} bat
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="rounded-[2px] border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-1 text-right">
            <span className="block text-[10px] font-bold tracking-wider text-[#065F46] uppercase">
              Composite
            </span>
            <span className="font-mono text-xl font-bold text-[#047857] tabular-nums">
              {fmtNum(player.composite_score, 1)}
            </span>
          </div>
          {onOpenDossier ? (
            <button
              type="button"
              onClick={onOpenDossier}
              title="Open Player Dossier Popup"
              className="focus-ring inline-flex items-center gap-1.5 rounded-[2px] border border-[#7DD3FC] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0369A1] transition-colors hover:bg-[#0284C7] hover:text-white"
            >
              <Expand className="h-3.5 w-3.5" />
              Dossier
            </button>
          ) : null}
        </div>
      </div>

      <div className="flex flex-1 flex-col justify-between p-5">
        <div className="h-[210px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={scorecardData}
              layout="vertical"
              margin={{ top: 4, right: 18, left: 10, bottom: 4 }}
            >
              <CartesianGrid
                stroke="#E2E8F0"
                strokeDasharray="3 3"
                horizontal={false}
              />
              <XAxis
                type="number"
                domain={[0, 100]}
                tick={{ fill: "#1E293B", fontSize: 11, fontWeight: 500 }}
                axisLine={{ stroke: "#CBD5E1" }}
                tickLine={false}
              />
              <YAxis
                type="category"
                dataKey="label"
                width={82}
                tick={{ fill: "#0F172A", fontSize: 12, fontWeight: 600 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: "#F0F9FF" }}
                contentStyle={{
                  backgroundColor: "#FFFFFF",
                  border: "1px solid #BAE6FD",
                  borderRadius: 3,
                  fontSize: 12,
                  color: "#0F172A",
                  boxShadow: "0 4px 12px rgba(15, 23, 42, 0.08)",
                }}
                formatter={(value: unknown) => [
                  `${fmtNum(Number(value), 1)} / 100`,
                  "Normalised Score",
                ]}
              />
              <Bar dataKey="score" radius={[0, 3, 3, 0]} barSize={20}>
                {scorecardData.map((entry, idx) => (
                  <Cell
                    key={entry.label}
                    fill={BAR_COLORS[idx % BAR_COLORS.length]}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="mt-4 rounded-[3px] border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
          <h3 className="mb-2 text-[10px] font-bold tracking-wider text-[#0369A1] uppercase">
            Weighted Formula Breakdown
          </h3>
          <div className="space-y-1.5">
            {player.breakdown.map((b) => (
              <div
                key={b.metric}
                className="flex items-center justify-between text-xs"
              >
                <span className="font-semibold text-[#0F172A]">
                  {fmtLabel(b.metric)}
                </span>
                <div className="flex items-center gap-3 font-mono tabular-nums">
                  <span className="text-[#1E293B]">
                    val {fmtNum(b.value, 1)}
                  </span>
                  <span className="text-[#3730A3]">
                    wt {fmtPct(b.weight, 0)}
                  </span>
                  <span className="text-[#075985]">
                    conf {fmtPct(b.confidence, 0)}
                  </span>
                  <span className="w-11 text-right font-bold text-[#059669]">
                    +{fmtNum(b.contribution, 1)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
