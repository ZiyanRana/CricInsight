interface ScoreboardCardProps {
  label: string;
  value: string;
  detail?: string;
  tone?: "emerald" | "azure" | "indigo" | "amber" | "rose" | "teal";
}

const TONE_STYLES = {
  emerald: {
    card: "bg-[#ECFDF5] border-[#A7F3D0] border-t-2 border-t-[#059669]",
    label: "text-[#065F46]",
    value: "text-[#047857]",
    detail: "text-[#065F46]/90",
  },
  azure: {
    card: "bg-[#F0F9FF] border-[#BAE6FD] border-t-2 border-t-[#0284C7]",
    label: "text-[#075985]",
    value: "text-[#0369A1]",
    detail: "text-[#075985]/90",
  },
  indigo: {
    card: "bg-[#EEF2FF] border-[#C7D2FE] border-t-2 border-t-[#4F46E5]",
    label: "text-[#3730A3]",
    value: "text-[#4338CA]",
    detail: "text-[#3730A3]/90",
  },
  amber: {
    card: "bg-[#FFFBEB] border-[#FDE68A] border-t-2 border-t-[#D97706]",
    label: "text-[#92400E]",
    value: "text-[#B45309]",
    detail: "text-[#92400E]/90",
  },
  rose: {
    card: "bg-[#FFF1F2] border-[#FECDD3] border-t-2 border-t-[#E11D48]",
    label: "text-[#9F1239]",
    value: "text-[#BE123C]",
    detail: "text-[#9F1239]/90",
  },
  teal: {
    card: "bg-[#F0FDFA] border-[#99F6E4] border-t-2 border-t-[#0D9488]",
    label: "text-[#115E59]",
    value: "text-[#0F766E]",
    detail: "text-[#115E59]/90",
  },
};

export function ScoreboardCard({
  label,
  value,
  detail,
  tone = "azure",
}: ScoreboardCardProps) {
  const s = TONE_STYLES[tone];
  return (
    <div
      className={`animate-fade-up flex flex-col justify-between rounded-[3px] border px-4 py-3.5 shadow-xs transition-transform duration-150 hover:-translate-y-0.5 ${s.card}`}
    >
      <span
        className={`text-[11px] font-bold tracking-wider uppercase ${s.label}`}
      >
        {label}
      </span>
      <div
        className={`mt-1.5 text-2xl font-bold tracking-tight tabular-nums sm:text-[1.75rem] ${s.value}`}
      >
        {value}
      </div>
      {detail ? (
        <span className={`mt-1 text-xs font-medium ${s.detail}`}>{detail}</span>
      ) : null}
    </div>
  );
}
