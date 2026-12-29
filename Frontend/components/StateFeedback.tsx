import { AlertTriangle, Inbox } from "lucide-react";

export function ErrorBanner({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="animate-fade-up flex flex-col gap-3 rounded-[3px] border border-[#FDA4AF] bg-[#FFF1F2] px-4 py-3 text-sm text-[#9F1239] sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-2.5">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#E11D48]" />
        <p className="font-medium leading-snug">{message}</p>
      </div>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="focus-ring shrink-0 rounded-[2px] border border-[#FB7185] bg-white px-3 py-1 text-xs font-semibold text-[#9F1239] transition-colors hover:bg-[#E11D48] hover:text-white"
        >
          Retry
        </button>
      ) : null}
    </div>
  );
}

export function EmptyState({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-[3px] border border-dashed border-[#93C5FD] bg-[#F0F9FF]/70 px-6 py-10 text-center">
      <Inbox className="mb-2 h-6 w-6 text-[#0284C7]" />
      <p className="text-base font-bold text-[#0F172A]">{title}</p>
      <p className="mt-1 max-w-md text-xs font-medium leading-relaxed text-[#334155]">
        {description}
      </p>
    </div>
  );
}

export function LedgerSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div
      className="panel-card divide-y divide-[#E2E8F0] p-4"
      aria-busy="true"
    >
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-4 py-2.5">
          <div className="h-3.5 w-1/3 animate-pulse rounded-[2px] bg-[#E2E8F0]" />
          <div className="h-3.5 w-1/6 animate-pulse rounded-[2px] bg-[#E2E8F0]" />
          <div className="h-3.5 w-1/6 animate-pulse rounded-[2px] bg-[#E2E8F0]" />
          <div className="ml-auto h-3.5 w-1/5 animate-pulse rounded-[2px] bg-[#E2E8F0]" />
        </div>
      ))}
    </div>
  );
}
