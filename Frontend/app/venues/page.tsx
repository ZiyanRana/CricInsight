"use client";

import { useCallback, useEffect, useState } from "react";
import { Info } from "lucide-react";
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
  getVenueProfile,
  getVenues,
  type VenueFormatPar,
  type VenueProfileResponse,
  type VenueRecord,
} from "@/lib/cricinsight";
import { fmtInt, fmtLabel, fmtNum, fmtPct } from "@/lib/format";

export default function VenuesPage() {
  const [venues, setVenues] = useState<VenueRecord[]>([]);
  const [venueSk, setVenueSk] = useState<number>(1);
  const [profile, setProfile] = useState<VenueProfileResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedFormat, setSelectedFormat] = useState<VenueFormatPar | null>(
    null
  );

  const loadVenues = useCallback(async () => {
    try {
      const res = await getVenues();
      setVenues(res.items);
      if (
        res.items.length > 0 &&
        !res.items.some((v) => v.venue_sk === venueSk)
      ) {
        setVenueSk(res.items[0].venue_sk);
      }
    } catch {
      // Allow manual venue_sk entry even if list fails
    }
  }, [venueSk]);

  const loadProfile = useCallback(async (sk: number) => {
    setLoading(true);
    setError(null);
    try {
      const res = await getVenueProfile(sk);
      setProfile(res);
    } catch (err) {
      setProfile(null);
      setError(
        err instanceof ApiError
          ? err.message
          : `Failed to load venue profile for SK #${sk}.`
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadVenues();
  }, [loadVenues]);

  useEffect(() => {
    void loadProfile(venueSk);
  }, [venueSk, loadProfile]);

  const primaryFormat = profile?.by_format[0] ?? null;

  const formatChartData =
    profile?.by_format.map((f) => ({
      format: f.format,
      par_runs: f.par_runs ? Math.round(f.par_runs * 10) / 10 : 0,
      implied_2nd: f.par_runs ? Math.round(f.par_runs * 0.94 * 10) / 10 : 0,
      run_rate: f.run_rate ? Math.round(f.run_rate * 100) / 100 : 0,
    })) ?? [];

  const conditionChartData =
    profile?.conditions.map((c) => ({
      condition: fmtLabel(c.weather_bucket),
      matches: c.matches,
    })) ?? [];

  return (
    <div>
      <PageHeader
        title="Venue Almanac"
        description="Historical par scores, pace-versus-spin wicket distributions, chase bias, and weather condition profiles across grounds."
        actions={
          <div className="flex items-center gap-2 text-xs">
            <label
              htmlFor="venue-select"
              className="text-[10px] font-bold text-[#0369A1] uppercase"
            >
              Ground
            </label>
            {venues.length > 0 ? (
              <select
                id="venue-select"
                value={venueSk}
                onChange={(e) => setVenueSk(Number(e.target.value))}
                className="focus-ring rounded-[2px] border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A]"
              >
                {venues.map((v) => (
                  <option key={v.venue_sk} value={v.venue_sk}>
                    {v.venue_name} ({v.city || v.country || `SK #${v.venue_sk}`})
                  </option>
                ))}
              </select>
            ) : (
              <input
                id="venue-select"
                type="number"
                min={1}
                value={venueSk}
                onChange={(e) =>
                  setVenueSk(Math.max(1, Number(e.target.value) || 1))
                }
                className="focus-ring w-20 rounded-[2px] border border-[#CBD5E1] bg-white px-2.5 py-1.5 font-mono text-xs font-semibold tabular-nums"
              />
            )}
          </div>
        }
      />

      {error ? (
        <div className="mb-6">
          <ErrorBanner message={error} onRetry={() => void loadProfile(venueSk)} />
        </div>
      ) : null}

      {loading ? (
        <LedgerSkeleton rows={6} />
      ) : !profile ? (
        <EmptyState
          title="No venue record found"
          description="Select another ground or ensure venue data has been loaded by the ETL pipeline."
        />
      ) : (
        <>
          <div className="panel-card animate-fade-up mb-6 flex flex-wrap items-center justify-between gap-4 bg-[#EEF2FF]/70 px-5 py-4">
            <div>
              <h2 className="text-lg font-bold text-[#0F172A]">
                {profile.venue.venue_name}
              </h2>
              <p className="mt-0.5 text-xs font-medium text-[#1E293B]">
                {[profile.venue.city, profile.venue.country]
                  .filter(Boolean)
                  .join(", ") || "Unknown location"}{" "}
                ·{" "}
                <span className="font-mono font-semibold text-[#3730A3]">
                  {profile.venue.lat !== null && profile.venue.lon !== null
                    ? `${fmtNum(profile.venue.lat, 4)}°, ${fmtNum(profile.venue.lon, 4)}°`
                    : "Coords unavailable"}
                </span>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="current">
                Pitch: {fmtLabel(profile.venue.pitch_archetype)}
              </Badge>
              <Badge variant="info">
                ID: {profile.venue.venue_natural_id}
              </Badge>
            </div>
          </div>

          <section className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
            <ScoreboardCard
              label="Historical Par Score"
              value={fmtNum(profile.venue.historical_par_runs, 1)}
              detail={
                primaryFormat
                  ? `${primaryFormat.format} avg 1st inns`
                  : "All formats"
              }
              tone="emerald"
            />
            <ScoreboardCard
              label="Run Rate"
              value={fmtNum(primaryFormat?.run_rate, 2)}
              detail="Runs per over across matches"
              tone="amber"
            />
            <ScoreboardCard
              label="Chase Win Rate"
              value={fmtPct(primaryFormat?.chase_win_rate, 0)}
              detail={
                primaryFormat?.chase_win_rate !== null &&
                primaryFormat?.chase_win_rate !== undefined
                  ? primaryFormat.chase_win_rate >= 0.55
                    ? "Chasing bias"
                    : primaryFormat.chase_win_rate <= 0.45
                    ? "Defending bias"
                    : "Balanced venue"
                  : "Insufficient decided chases"
              }
              tone="azure"
            />
            <ScoreboardCard
              label="Pace / Spin Wkts"
              value={`${fmtPct(profile.venue.pace_wicket_share, 0)} / ${fmtPct(profile.venue.spin_wicket_share, 0)}`}
              detail="Share of bowler wickets"
              tone="rose"
            />
          </section>

          <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="panel-card animate-fade-up-delay-1 overflow-hidden bg-white lg:col-span-7">
              <div className="border-b border-[var(--border)] bg-[#F0F9FF] px-5 py-3.5">
                <h3 className="text-base font-bold text-[#0F172A]">
                  Par Score Comparison by Format
                </h3>
                <p className="text-xs font-medium text-[#0369A1]">
                  1st innings par total alongside estimated 2nd innings baseline
                </p>
              </div>
              <div className="p-5">
                <div className="h-[260px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={formatChartData}
                      margin={{ top: 8, right: 16, left: 0, bottom: 8 }}
                    >
                      <CartesianGrid
                        stroke="#E2E8F0"
                        strokeDasharray="3 3"
                        vertical={false}
                      />
                      <XAxis
                        dataKey="format"
                        tick={{ fill: "#0F172A", fontSize: 12, fontWeight: 600 }}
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
                          border: "1px solid #BAE6FD",
                          borderRadius: 3,
                          fontSize: 12,
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: 11, fontWeight: 600 }} />
                      <Bar
                        dataKey="par_runs"
                        name="1st Inns Par"
                        fill="#0EA5E9"
                        radius={[3, 3, 0, 0]}
                      />
                      <Bar
                        dataKey="implied_2nd"
                        name="2nd Inns Baseline"
                        fill="#10B981"
                        radius={[3, 3, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            <div className="panel-card animate-fade-up-delay-2 overflow-hidden bg-white lg:col-span-5">
              <div className="border-b border-[var(--border)] bg-[#F0FDFA] px-5 py-3.5">
                <h3 className="text-base font-bold text-[#0F172A]">
                  Weather Condition Breakdown
                </h3>
                <p className="text-xs font-medium text-[#115E59]">
                  Match distribution from{" "}
                  <code className="font-mono">mart.fact_match_conditions</code>
                </p>
              </div>

              <div className="p-5">
                {conditionChartData.length === 0 ? (
                  <EmptyState
                    title="No weather observations"
                    description="Run ETL with live weather or cached Open-Meteo files to populate condition buckets."
                  />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr>
                          <th className="data-header-cell px-3 py-2">
                            Weather Bucket
                          </th>
                          <th className="data-header-cell px-3 py-2 text-right">
                            Matches
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {profile.conditions.map((c) => (
                          <tr key={c.weather_bucket} className="data-row">
                            <td className="px-3 py-2.5 font-semibold text-[#0F172A]">
                              {fmtLabel(c.weather_bucket)}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono font-semibold text-[#0284C7] tabular-nums">
                              {fmtInt(c.matches)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <div className="mt-5 mb-2 flex items-center justify-between">
                  <h4 className="text-[10px] font-bold tracking-wider text-[#0369A1] uppercase">
                    Format Summary (Click row for details)
                  </h4>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr>
                        <th className="data-header-cell px-2.5 py-2">Format</th>
                        <th className="data-header-cell px-2.5 py-2 text-right">
                          Matches
                        </th>
                        <th className="data-header-cell px-2.5 py-2 text-right">
                          Par
                        </th>
                        <th className="data-header-cell px-2.5 py-2 text-right">
                          RR
                        </th>
                        <th className="data-header-cell px-2.5 py-2 text-right">
                          Chase %
                        </th>
                      </tr>
                    </thead>
                    <tbody className="font-mono tabular-nums">
                      {profile.by_format.map((f) => (
                        <tr
                          key={f.format}
                          onClick={() => setSelectedFormat(f)}
                          className="data-row cursor-pointer"
                        >
                          <td className="px-2.5 py-2 font-sans font-bold text-[#0F172A]">
                            <span className="inline-flex items-center gap-1">
                              {f.format}
                              <Info className="h-3 w-3 text-[#0284C7]" />
                            </span>
                          </td>
                          <td className="px-2.5 py-2 text-right text-[#0F172A]">
                            {fmtInt(f.matches)}
                          </td>
                          <td className="px-2.5 py-2 text-right text-[#0F172A]">
                            {fmtNum(f.par_runs, 1)}
                          </td>
                          <td className="px-2.5 py-2 text-right text-[#0284C7] font-semibold">
                            {fmtNum(f.run_rate, 2)}
                          </td>
                          <td className="px-2.5 py-2 text-right font-semibold text-[#059669]">
                            {fmtPct(f.chase_win_rate, 0)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </section>
        </>
      )}

      {/* Format Detail Popup Modal */}
      <Modal
        open={!!selectedFormat && !!profile}
        onClose={() => setSelectedFormat(null)}
        title={
          selectedFormat && profile
            ? `${profile.venue.venue_name} — ${selectedFormat.format} Par Analysis`
            : "Format Analysis"
        }
        subtitle="Venue-format scoring benchmark & tactical summary"
        maxWidthClass="max-w-xl"
      >
        {selectedFormat && profile ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <ScoreboardCard
                label="Matches Sampled"
                value={fmtInt(selectedFormat.matches)}
                tone="azure"
              />
              <ScoreboardCard
                label="1st Innings Par"
                value={fmtNum(selectedFormat.par_runs, 1)}
                tone="emerald"
              />
              <ScoreboardCard
                label="Scoring Run Rate"
                value={fmtNum(selectedFormat.run_rate, 2)}
                tone="amber"
              />
              <ScoreboardCard
                label="Chase Win Rate"
                value={fmtPct(selectedFormat.chase_win_rate, 0)}
                tone="indigo"
              />
            </div>
            <div className="rounded-[3px] border border-[#BAE6FD] bg-[#F0F9FF] p-3.5 text-xs font-medium text-[#075985]">
              Pitch archetype is classified as{" "}
              <strong className="font-bold text-[#0F172A]">
                {fmtLabel(profile.venue.pitch_archetype)}
              </strong>{" "}
              with{" "}
              <strong className="font-mono">
                {fmtPct(profile.venue.pace_wicket_share, 0)}
              </strong>{" "}
              pace and{" "}
              <strong className="font-mono">
                {fmtPct(profile.venue.spin_wicket_share, 0)}
              </strong>{" "}
              spin wicket share.
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
