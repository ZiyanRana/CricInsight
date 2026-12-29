interface PageHeaderProps {
  title: string;
  description: string;
  actions?: React.ReactNode;
}

export function PageHeader({ title, description, actions }: PageHeaderProps) {
  return (
    <div className="animate-fade-up mb-6 flex flex-col gap-3 rounded-[3px] border border-[#BAE6FD] bg-gradient-to-r from-[#F0F9FF] via-white to-[#ECFDF5] px-5 py-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
      <div className="max-w-3xl">
        <h1 className="text-xl font-bold tracking-tight text-[#0F172A] sm:text-2xl">
          {title}
        </h1>
        <p className="mt-1 text-sm font-medium text-[#1E293B]">{description}</p>
      </div>
      {actions ? <div className="shrink-0">{actions}</div> : null}
    </div>
  );
}
