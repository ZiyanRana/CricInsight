type BadgeVariant =
  | "current"
  | "closed"
  | "pass"
  | "fail"
  | "warn"
  | "inxi"
  | "bench"
  | "info"
  | "neutral";

const STYLES: Record<BadgeVariant, string> = {
  current: "bg-[#D1FAE5] text-[#065F46] border border-[#6EE7B7]",
  closed: "bg-[#FFE4E6] text-[#9F1239] border border-[#FDA4AF]",
  pass: "bg-[#D1FAE5] text-[#065F46] border border-[#6EE7B7]",
  fail: "bg-[#FFE4E6] text-[#9F1239] border border-[#FDA4AF]",
  warn: "bg-[#FEF3C7] text-[#92400E] border border-[#FCD34D]",
  inxi: "bg-[#059669] text-white border border-[#059669]",
  bench: "bg-[#E2E8F0] text-[#1E293B] border border-[#CBD5E1]",
  info: "bg-[#E0F2FE] text-[#075985] border border-[#7DD3FC]",
  neutral: "bg-[#EEF2FF] text-[#3730A3] border border-[#C7D2FE]",
};

interface BadgeProps {
  variant: BadgeVariant;
  children: React.ReactNode;
}

export function Badge({ variant, children }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center rounded-[2px] px-2 py-0.5 text-[10px] font-bold tracking-wide uppercase ${STYLES[variant]}`}
    >
      {children}
    </span>
  );
}
