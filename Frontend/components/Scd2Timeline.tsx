"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { Badge } from "@/components/Badge";
import type { Scd2HistoryResponse } from "@/lib/cricinsight";
import { fmtDate, fmtLabel, truncateHash } from "@/lib/format";

export function Scd2Timeline({
  history,
  loading,
}: {
  history: Scd2HistoryResponse | null;
  loading: boolean;
}) {
  const [copiedHash, setCopiedHash] = useState<string | null>(null);

  const handleCopy = async (hash: string) => {
    try {
      await navigator.clipboard.writeText(hash);
      setCopiedHash(hash);
      setTimeout(() => setCopiedHash(null), 1600);
    } catch {
      // Clipboard API may be unavailable in restricted contexts
    }
  };

  if (loading) {
    return (
      <div className="panel-card p-5">
        <div className="h-4 w-48 animate-pulse rounded-[2px] bg-[#E2E8F0]" />
        <div className="mt-5 space-y-4">
          <div className="h-20 animate-pulse rounded-[2px] bg-[#E2E8F0]" />
          <div className="h-20 animate-pulse rounded-[2px] bg-[#E2E8F0]" />
        </div>
      </div>
    );
  }

  if (!history || history.versions.length === 0) {
    return (
      <div className="panel-card bg-[#F8FAFC] p-5 text-sm font-medium text-[#1E293B]">
        No SCD Type 2 version history loaded for the selected player.
      </div>
    );
  }

  const ordered = [...history.versions].sort((a, b) =>
    b.valid_from.localeCompare(a.valid_from)
  );

  return (
    <div className="panel-card animate-fade-up-delay-2 overflow-hidden bg-white">
      <div className="flex items-center justify-between border-b border-[var(--border)] bg-[#F0FDFA] px-5 py-3.5">
        <div>
          <h3 className="text-base font-bold text-[#0F172A]">
            SCD Type 2 Version History
          </h3>
          <p className="font-mono text-[11px] font-medium text-[#115E59]">
            Natural ID: {history.player_id} · {history.versions.length}{" "}
            {history.versions.length === 1 ? "version" : "versions"}
          </p>
        </div>
      </div>

      <div className="p-5">
        <ol className="relative space-y-4 border-l-2 border-[#BAE6FD] pl-5">
          {ordered.map((v) => {
            const isCurrent = v.is_current === 1;
            return (
              <li key={`${v.player_sk}-${v.valid_from}`} className="relative">
                <span
                  aria-hidden="true"
                  className={`absolute top-2 -left-[25px] h-2.5 w-2.5 rounded-full border-2 border-white ${
                    isCurrent ? "bg-[#10B981]" : "bg-[#F43F5E]"
                  }`}
                />
                <div
                  className={`rounded-[3px] border p-3.5 transition-colors ${
                    isCurrent
                      ? "border-[#A7F3D0] bg-[#ECFDF5]"
                      : "border-[#FECDD3] bg-[#FFF1F2]/75"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Badge variant={isCurrent ? "current" : "closed"}>
                        {isCurrent ? "Current" : "Closed"}
                      </Badge>
                      <span className="font-mono text-xs font-bold text-[#0F172A] tabular-nums">
                        SK #{v.player_sk}
                      </span>
                    </div>
                    <span className="font-mono text-[11px] font-semibold text-[#1E293B] tabular-nums">
                      {fmtDate(v.valid_from)} → {fmtDate(v.valid_to)}
                    </span>
                  </div>

                  <div className="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
                    <div>
                      <span className="font-medium text-[#334155]">Role: </span>
                      <span className="font-semibold text-[#0F172A]">
                        {fmtLabel(v.role_tag)}
                      </span>
                    </div>
                    <div>
                      <span className="font-medium text-[#334155]">Team: </span>
                      <span className="font-semibold text-[#0F172A]">
                        {fmtLabel(v.team_name)}
                      </span>
                    </div>
                    <div>
                      <span className="font-medium text-[#334155]">Bat: </span>
                      <span className="font-medium text-[#0F172A]">
                        {fmtLabel(v.batting_hand)}
                      </span>
                    </div>
                    <div>
                      <span className="font-medium text-[#334155]">Bowl: </span>
                      <span className="font-medium text-[#0F172A]">
                        {fmtLabel(v.bowling_style)}
                      </span>
                    </div>
                  </div>

                  <div className="mt-2.5 flex items-center justify-between border-t border-slate-200/80 pt-2">
                    <span className="font-mono text-[11px] font-medium text-[#1E293B]">
                      hash: {truncateHash(v.row_hash, 18)}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopy(v.row_hash)}
                      className="focus-ring inline-flex items-center gap-1 rounded-[2px] border border-[var(--border)] bg-white px-2 py-0.5 font-mono text-[10px] font-semibold text-[#0F172A] transition-colors hover:border-[#0284C7] hover:bg-[#F0F9FF] hover:text-[#0369A1]"
                    >
                      {copiedHash === v.row_hash ? (
                        <>
                          <Check className="h-3 w-3 text-[#059669]" /> Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" /> Copy
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
