"use client";

import { useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { PlayerMetrics, PlayerSplitsResponse } from "@/lib/cricinsight";
import { fmtInt, fmtLabel, fmtNum } from "@/lib/format";

interface SplitTableRow {
  dimension: string;
  bucket: string;
  m: PlayerMetrics;
}

export function SplitsPanel({
  splits,
  loading,
}: {
  splits: PlayerSplitsResponse | null;
  loading: boolean;
}) {
  const [view, setView] = useState<"chart" | "table">("chart");

  if (loading) {
    return (
      <div className="panel-card p-5">
        <div className="h-4 w-52 animate-pulse rounded-[2px] bg-[#E2E8F0]" />
        <div className="mt-4 h-56 animate-pulse rounded-[2px] bg-[#E2E8F0]" />
      </div>
    );
  }

  if (!splits) {
    return (
      <div className="panel-card bg-[#F8FAFC] p-5 text-sm font-medium text-[#1E293B]">
        Select a player to inspect situational splits.
      </div>
    );
  }

  const allRows: SplitTableRow[] = [
    ...Object.entries(splits.innings_order).map(([bucket, m]) => ({
      dimension: "Innings Order",
      bucket,
      m,
    })),
    ...Object.entries(splits.weather).map(([bucket, m]) => ({
      dimension: "Weather",
      bucket,
      m,
    })),
    ...Object.entries(splits.pitch).map(([bucket, m]) => ({
      dimension: "Pitch",
      bucket,
      m,
    })),
    ...Object.entries(splits.home_away).map(([bucket, m]) => ({
      dimension: "Venue Context",
      bucket,
      m,
    })),
  ];

  const chartData = [
    ...Object.entries(splits.innings_order).map(([bucket, m]) => ({
      name: fmtLabel(bucket),
      strike_rate: m.strike_rate ? Math.round(m.strike_rate * 10) / 10 : 0,
      runs: m.runs,
    })),
    ...Object.entries(splits.weather).map(([bucket, m]) => ({
      name: `Weather: ${fmtLabel(bucket)}`,
      strike_rate: m.strike_rate ? Math.round(m.strike_rate * 10) / 10 : 0,
      runs: m.runs,
    })),
  ];

  return (
    <div className="panel-card animate-fade-up-delay-2 overflow-hidden bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] bg-[#EEF2FF] px-5 py-3.5">
        <div>
          <h3 className="text-base font-bold text-[#0F172A]">
            Situational Splits — {splits.player.full_name}
          </h3>
          <p className="text-xs font-medium text-[#3730A3]">
            Innings order, weather conditions, pitch archetype, and venue context
          </p>
        </div>
        <div
          className="inline-flex rounded-[2px] border border-[#C7D2FE] bg-white p-0.5 text-[11px] font-semibold"
          role="group"
          aria-label="Splits view mode"
        >
          <button
            type="button"
            onClick={() => setView("chart")}
            className={`focus-ring rounded-[2px] px-3 py-1 transition-colors ${
              view === "chart"
                ? "bg-[#4F46E5] text-white"
                : "text-[#1E293B] hover:bg-[#EEF2FF]"
            }`}
          >
            Chart
          </button>
          <button
            type="button"
            onClick={() => setView("table")}
            className={`focus-ring rounded-[2px] px-3 py-1 transition-colors ${
              view === "table"
                ? "bg-[#4F46E5] text-white"
                : "text-[#1E293B] hover:bg-[#EEF2FF]"
            }`}
          >
            Table
          </button>
        </div>
      </div>

      <div className="p-5">
        {view === "chart" ? (
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                margin={{ top: 10, right: 12, left: 0, bottom: 20 }}
              >
                <CartesianGrid
                  stroke="#E2E8F0"
                  strokeDasharray="3 3"
                  vertical={false}
                />
                <XAxis
                  dataKey="name"
                  tick={{ fill: "#0F172A", fontSize: 11, fontWeight: 500 }}
                  axisLine={{ stroke: "#CBD5E1" }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: "#1E293B", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: "#F0F9FF" }}
                  contentStyle={{
                    backgroundColor: "#FFFFFF",
                    border: "1px solid #C7D2FE",
                    borderRadius: 3,
                    fontSize: 12,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 11, fontWeight: 600 }} />
                <Bar
                  dataKey="runs"
                  name="Runs"
                  fill="#0EA5E9"
                  radius={[3, 3, 0, 0]}
                />
                <Bar
                  dataKey="strike_rate"
                  name="Strike Rate"
                  fill="#10B981"
                  radius={[3, 3, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr>
                  <th className="data-header-cell px-2.5 py-2">Dimension</th>
                  <th className="data-header-cell px-2.5 py-2">Bucket</th>
                  <th className="data-header-cell px-2.5 py-2 text-right">Inns</th>
                  <th className="data-header-cell px-2.5 py-2 text-right">Runs</th>
                  <th className="data-header-cell px-2.5 py-2 text-right">SR</th>
                  <th className="data-header-cell px-2.5 py-2 text-right">Wkts</th>
                  <th className="data-header-cell px-2.5 py-2 text-right">Econ</th>
                  <th className="data-header-cell px-2.5 py-2 text-right">Par Δ</th>
                </tr>
              </thead>
              <tbody className="font-mono tabular-nums">
                {allRows.map((row) => (
                  <tr key={`${row.dimension}-${row.bucket}`} className="data-row">
                    <td className="px-2.5 py-2 font-sans font-medium text-[#334155]">
                      {row.dimension}
                    </td>
                    <td className="px-2.5 py-2 font-sans font-semibold text-[#0F172A]">
                      {fmtLabel(row.bucket)}
                    </td>
                    <td className="px-2.5 py-2 text-right text-[#0F172A]">
                      {fmtInt(Math.max(row.m.innings, row.m.bowling_innings))}
                    </td>
                    <td className="px-2.5 py-2 text-right text-[#0F172A]">
                      {fmtInt(row.m.runs)}
                    </td>
                    <td className="px-2.5 py-2 text-right text-[#0284C7] font-semibold">
                      {fmtNum(row.m.strike_rate, 1)}
                    </td>
                    <td className="px-2.5 py-2 text-right font-semibold text-[#E11D48]">
                      {fmtInt(row.m.wickets)}
                    </td>
                    <td className="px-2.5 py-2 text-right text-[#0F172A]">
                      {fmtNum(row.m.economy, 2)}
                    </td>
                    <td className="px-2.5 py-2 text-right font-semibold text-[#059669]">
                      {row.m.par_runs_delta !== null
                        ? `${row.m.par_runs_delta >= 0 ? "+" : ""}${fmtNum(row.m.par_runs_delta, 1)}`
                        : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
