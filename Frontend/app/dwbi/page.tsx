"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ExternalLink } from "lucide-react";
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
  type BusMatrixRow,
  type DqCheckRecord,
  type EtlRunDetailResponse,
  type EtlRunRecord,
  getBusMatrix,
  getDqChecks,
  getEtlRunDetail,
  getEtlRuns,
} from "@/lib/cricinsight";
import { fmtDateTime, fmtInt, fmtNum, fmtPct, truncateHash } from "@/lib/format";

export default function DwbiAuditPage() {
  const [busRows, setBusRows] = useState<BusMatrixRow[]>([]);
  const [lineage, setLineage] = useState<string[]>([]);
  const [runs, setRuns] = useState<EtlRunRecord[]>([]);
  const [dqChecks, setDqChecks] = useState<DqCheckRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [dqFilter, setDqFilter] = useState<"all" | "passed" | "failed">("all");
  const [inspectRun, setInspectRun] = useState<EtlRunRecord | null>(null);
  const [runDetail, setRunDetail] = useState<EtlRunDetailResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState<boolean>(false);

  const loadAudit = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [busRes, runsRes, dqRes] = await Promise.all([
        getBusMatrix(),
        getEtlRuns(30, 0),
        getDqChecks(),
      ]);
      setBusRows(busRes.rows);
      setLineage(busRes.raw.lineage);
      setRuns(runsRes.items);
      setDqChecks(dqRes.items);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Failed to load DWBI audit metadata."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAudit();
  }, [loadAudit]);

  const openRunInspector = async (run: EtlRunRecord) => {
    setInspectRun(run);
    setDetailLoading(true);
    try {
      const detail = await getEtlRunDetail(run.run_id);
      setRunDetail(detail);
    } catch {
      setRunDetail(null);
    } finally {
      setDetailLoading(false);
    }
  };

  const filteredRuns = useMemo(
    () =>
      statusFilter === "all"
        ? runs
        : runs.filter((r) => r.status === statusFilter),
    [runs, statusFilter]
  );

  const filteredDq = useMemo(() => {
    if (dqFilter === "passed") return dqChecks.filter((c) => c.passed === 1);
    if (dqFilter === "failed") return dqChecks.filter((c) => c.passed === 0);
    return dqChecks;
  }, [dqChecks, dqFilter]);

  const passRate = useMemo(() => {
    if (!dqChecks.length) return null;
    const passed = dqChecks.filter((c) => c.passed === 1).length;
    return passed / dqChecks.length;
  }, [dqChecks]);

  const totalQuarantined = useMemo(
    () => runs.reduce((sum, r) => sum + (r.quarantine_count || 0), 0),
    [runs]
  );

  const dqSummaryData = useMemo(() => {
    const passed = dqChecks.filter((c) => c.passed === 1).length;
    const failed = dqChecks.length - passed;
    return [
      { label: "Passed", count: passed, color: "#10B981" },
      { label: "Failed / Warn", count: failed, color: "#F43F5E" },
    ];
  }, [dqChecks]);

  const latestRun = runs[0] ?? null;

  return (
    <div>
      <PageHeader
        title="DWBI Audit & Lineage Console"
        description="Kimball bus matrix, Data Vault 2.0 lineage, ETL execution audit trail, quarantined payloads, and automated data-quality reconciliation."
      />

      {error ? (
        <div className="mb-6">
          <ErrorBanner message={error} onRetry={() => void loadAudit()} />
        </div>
      ) : null}

      {/* Audit KPI Strip */}
      <section className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <ScoreboardCard
          label="Total ETL Runs"
          value={loading ? "—" : fmtInt(runs.length)}
          detail="Recorded in audit.etl_runs"
          tone="azure"
        />
        <ScoreboardCard
          label="Latest Run Status"
          value={latestRun ? latestRun.status.toUpperCase() : "—"}
          detail={latestRun ? `${latestRun.mode} mode` : "No runs yet"}
          tone={latestRun?.status === "success" ? "emerald" : "rose"}
        />
        <ScoreboardCard
          label="Quarantined Rows"
          value={loading ? "—" : fmtInt(totalQuarantined)}
          detail="Rejected malformed payloads"
          tone={totalQuarantined > 0 ? "rose" : "indigo"}
        />
        <ScoreboardCard
          label="DQ Pass Rate"
          value={loading ? "—" : fmtPct(passRate, 0)}
          detail={`${dqChecks.filter((c) => c.passed === 1).length}/${dqChecks.length} checks passing`}
          tone="amber"
        />
      </section>

      {loading ? (
        <LedgerSkeleton rows={8} />
      ) : (
        <div className="space-y-6">
          {/* Lineage Bar + DQ Summary Chart */}
          <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="panel-card animate-fade-up-delay-1 overflow-hidden bg-white lg:col-span-8">
              <div className="border-b border-[var(--border)] bg-[#F0F9FF] px-5 py-3.5">
                <h2 className="text-base font-bold text-[#0F172A]">
                  End-to-End Warehouse Lineage
                </h2>
                <p className="text-xs font-medium text-[#0369A1]">
                  Immutable append-only raw zone through Data Vault 2.0 to
                  conformed star-schema marts
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 p-5">
                {lineage.map((step, i) => (
                  <div key={step} className="flex items-center gap-2">
                    <span className="rounded-[2px] border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-1.5 font-mono text-xs font-bold text-[#065F46]">
                      {step}
                    </span>
                    {i < lineage.length - 1 ? (
                      <span className="font-mono text-xs font-bold text-[#0284C7]">
                        →
                      </span>
                    ) : null}
                  </div>
                ))}
              </div>
            </div>

            <div className="panel-card animate-fade-up-delay-1 overflow-hidden bg-white lg:col-span-4">
              <div className="border-b border-[var(--border)] bg-[#EEF2FF] px-5 py-3.5">
                <h2 className="text-base font-bold text-[#0F172A]">
                  DQ Check Summary
                </h2>
              </div>
              <div className="p-4">
                <div className="h-[110px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={dqSummaryData}
                      layout="vertical"
                      margin={{ top: 4, right: 16, left: 6, bottom: 4 }}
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
                        dataKey="label"
                        width={82}
                        tick={{ fill: "#0F172A", fontSize: 11, fontWeight: 600 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "#FFFFFF",
                          border: "1px solid #C7D2FE",
                          borderRadius: 3,
                          fontSize: 11,
                        }}
                      />
                      <Bar dataKey="count" barSize={18} radius={[0, 3, 3, 0]}>
                        {dqSummaryData.map((d) => (
                          <Cell key={d.label} fill={d.color} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </section>

          {/* Kimball Bus Matrix */}
          <section className="panel-card animate-fade-up-delay-2 overflow-hidden bg-white">
            <div className="border-b border-[var(--border)] bg-[#F0FDFA] px-5 py-3.5">
              <h2 className="text-base font-bold text-[#0F172A]">
                Kimball Bus Matrix &amp; Vault Sources
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr>
                    <th className="data-header-cell px-4 py-2.5">Mart Table</th>
                    <th className="data-header-cell px-3 py-2.5">Grain</th>
                    <th className="data-header-cell px-3 py-2.5">
                      Conformed Dimensions
                    </th>
                    <th className="data-header-cell px-3 py-2.5">
                      Vault Sources
                    </th>
                    <th className="data-header-cell px-3 py-2.5">
                      SCD Strategy
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {busRows.map((row) => (
                    <tr key={row.mart_table} className="data-row align-top">
                      <td className="px-4 py-3 font-mono font-bold text-[#059669]">
                        {row.mart_table}
                      </td>
                      <td className="px-3 py-3 font-medium text-[#0F172A]">
                        {row.grain}
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex flex-wrap gap-1">
                          {row.conformed_dimensions.map((d) => (
                            <Badge key={d} variant="info">
                              {d}
                            </Badge>
                          ))}
                        </div>
                      </td>
                      <td className="px-3 py-3 font-mono text-[11px] font-medium text-[#3730A3]">
                        {row.vault_sources.join(", ")}
                      </td>
                      <td className="px-3 py-3 font-medium text-[#1E293B]">
                        {row.scd_strategy}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* ETL Run History */}
          <section className="panel-card animate-fade-up-delay-2 overflow-hidden bg-white">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] bg-[#F0F9FF] px-5 py-3.5">
              <h2 className="text-base font-bold text-[#0F172A]">
                ETL Run History (
                <code className="font-mono text-xs text-[#0369A1]">
                  audit.etl_runs
                </code>
                )
              </h2>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="focus-ring rounded-[2px] border border-[#CBD5E1] bg-white px-2.5 py-1 text-xs font-semibold text-[#0F172A]"
              >
                <option value="all">All Statuses</option>
                <option value="success">Success</option>
                <option value="failed">Failed</option>
                <option value="failed_dq">Failed DQ</option>
              </select>
            </div>
            {filteredRuns.length === 0 ? (
              <div className="p-5">
                <EmptyState
                  title="No matching ETL runs"
                  description="Trigger the pipeline via CLI or POST /api/v1/etl/run to record audit entries."
                />
              </div>
            ) : (
              <div className="divide-y divide-[#E2E8F0]">
                {filteredRuns.map((r) => (
                  <button
                    key={r.run_id}
                    type="button"
                    onClick={() => void openRunInspector(r)}
                    className="focus-ring flex w-full flex-wrap items-center justify-between gap-3 px-5 py-3 text-left text-xs transition-colors hover:bg-[#F0F9FF]"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono font-bold text-[#0F172A]">
                        {truncateHash(r.run_id, 14)}
                      </span>
                      <Badge variant={r.status === "success" ? "pass" : "fail"}>
                        {r.status}
                      </Badge>
                      <Badge variant="neutral">{r.mode}</Badge>
                    </div>
                    <div className="flex flex-wrap items-center gap-5 font-mono text-[11px] font-medium text-[#1E293B] tabular-nums">
                      <span>{fmtDateTime(r.started_at)}</span>
                      <span>{fmtNum(r.duration_seconds, 2)}s</span>
                      <span>
                        q:{" "}
                        <strong
                          className={
                            r.quarantine_count > 0
                              ? "text-[#E11D48]"
                              : "text-[#059669]"
                          }
                        >
                          {r.quarantine_count}
                        </strong>
                      </span>
                      <span className="inline-flex items-center gap-1 font-sans font-semibold text-[#0284C7]">
                        Inspect <ExternalLink className="h-3 w-3" />
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* Data Quality Results */}
          <section className="panel-card animate-fade-up-delay-2 overflow-hidden bg-white">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] bg-[#ECFDF5] px-5 py-3.5">
              <h2 className="text-base font-bold text-[#0F172A]">
                Data Quality &amp; Reconciliation (
                <code className="font-mono text-xs text-[#065F46]">
                  audit.dq_results
                </code>
                )
              </h2>
              <div className="inline-flex rounded-[2px] border border-[#A7F3D0] bg-white p-0.5 text-[10px] font-bold">
                {(["all", "passed", "failed"] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setDqFilter(f)}
                    className={`focus-ring rounded-[2px] px-2.5 py-1 uppercase transition-colors ${
                      dqFilter === f
                        ? "bg-[#059669] text-white"
                        : "text-[#0F172A] hover:bg-[#ECFDF5]"
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr>
                    <th className="data-header-cell px-4 py-2.5">Check Name</th>
                    <th className="data-header-cell px-3 py-2.5">Severity</th>
                    <th className="data-header-cell px-3 py-2.5 text-right">
                      Violations
                    </th>
                    <th className="data-header-cell px-4 py-2.5 text-right">
                      Status
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredDq.map((c) => (
                    <tr
                      key={`${c.run_id}-${c.check_name}`}
                      className="data-row"
                    >
                      <td className="px-4 py-2.5 font-mono font-semibold text-[#0F172A]">
                        {c.check_name}
                      </td>
                      <td className="px-3 py-2.5">
                        <Badge
                          variant={c.severity === "error" ? "info" : "warn"}
                        >
                          {c.severity}
                        </Badge>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-semibold text-[#0F172A] tabular-nums">
                        {fmtInt(c.violations)}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <Badge
                          variant={
                            c.passed === 1
                              ? "pass"
                              : c.severity === "warn"
                              ? "warn"
                              : "fail"
                          }
                        >
                          {c.passed === 1
                            ? "Pass"
                            : c.severity === "warn"
                            ? "Warn"
                            : "Fail"}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* ETL Run Inspector Popup Modal */}
      <Modal
        open={!!inspectRun}
        onClose={() => {
          setInspectRun(null);
          setRunDetail(null);
        }}
        title={
          inspectRun
            ? `ETL Run Inspector — ${truncateHash(inspectRun.run_id, 16)}`
            : "ETL Run Inspector"
        }
        subtitle={
          inspectRun
            ? `${inspectRun.mode.toUpperCase()} · ${fmtDateTime(inspectRun.started_at)}`
            : undefined
        }
        maxWidthClass="max-w-3xl"
      >
        {inspectRun ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {Object.entries(inspectRun.row_counts).map(([k, v]) => (
                <ScoreboardCard
                  key={k}
                  label={k}
                  value={fmtInt(v)}
                  tone="azure"
                />
              ))}
            </div>
            {inspectRun.error ? (
              <div className="rounded-[3px] border border-[#FDA4AF] bg-[#FFF1F2] p-3 font-mono text-xs text-[#9F1239]">
                {inspectRun.error}
              </div>
            ) : null}
            <div className="panel-card overflow-hidden bg-white">
              <div className="border-b border-[var(--border)] bg-[#EEF2FF] px-4 py-2.5 text-xs font-bold text-[#3730A3] uppercase">
                Quarantine Records (audit.quarantine_records)
              </div>
              <div className="p-4 text-xs">
                {detailLoading ? (
                  <p className="font-medium text-[#1E293B]">
                    Loading quarantine records…
                  </p>
                ) : !runDetail || runDetail.quarantine.length === 0 ? (
                  <p className="font-medium text-[#059669]">
                    No quarantined records for this run.
                  </p>
                ) : (
                  <pre className="max-h-64 overflow-x-auto rounded-[2px] border border-[#CBD5E1] bg-[#F8FAFC] p-3 font-mono text-[11px] text-[#0F172A]">
                    {JSON.stringify(runDetail.quarantine, null, 2)}
                  </pre>
                )}
              </div>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
