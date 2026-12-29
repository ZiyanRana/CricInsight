"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  BarChart3,
  Database,
  MapPin,
  Menu,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import { getHealth } from "@/lib/cricinsight";

const NAV_ITEMS = [
  {
    href: "/",
    label: "Rankings & Splits",
    subtitle: "Role-fit & player dossier",
    icon: BarChart3,
  },
  {
    href: "/venues",
    label: "Venue Almanac",
    subtitle: "Par scores & conditions",
    icon: MapPin,
  },
  {
    href: "/xi-builder",
    label: "Playing XI Builder",
    subtitle: "Squad balance & swaps",
    icon: Users,
  },
  {
    href: "/dwbi",
    label: "DWBI Audit",
    subtitle: "Bus matrix, ETL & DQ",
    icon: Database,
  },
];

export function SidebarNav() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [apiStatus, setApiStatus] = useState<"checking" | "online" | "offline">(
    "checking"
  );

  useEffect(() => {
    let active = true;
    const check = async () => {
      try {
        const res = await getHealth();
        if (active) {
          setApiStatus(res.status === "ok" ? "online" : "offline");
        }
      } catch {
        if (active) setApiStatus("offline");
      }
    };
    void check();
    const timer = setInterval(() => void check(), 30000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  const statusConfig =
    apiStatus === "online"
      ? {
          dot: "bg-[#10B981]",
          bg: "bg-[#ECFDF5] border-[#A7F3D0]",
          text: "text-[#065F46]",
          label: "API Connected",
        }
      : apiStatus === "offline"
      ? {
          dot: "bg-[#F43F5E]",
          bg: "bg-[#FFF1F2] border-[#FECDD3]",
          text: "text-[#9F1239]",
          label: "API Offline",
        }
      : {
          dot: "bg-[#F59E0B] animate-pulse",
          bg: "bg-[#FFFBEB] border-[#FDE68A]",
          text: "text-[#92400E]",
          label: "Checking API…",
        };

  const navContent = (
    <div className="flex h-full flex-col justify-between bg-white">
      <div>
        {/* Brand Masthead */}
        <div className="border-b border-[var(--border)] bg-gradient-to-r from-[#F0F9FF] to-[#ECFDF5] px-4 py-4">
          <Link
            href="/"
            onClick={() => setMobileOpen(false)}
            className="focus-ring flex items-center gap-3 rounded-[2px]"
          >
            <span
              aria-hidden="true"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[3px] bg-gradient-to-br from-[#0284C7] to-[#059669] text-white shadow-sm"
            >
              <Activity className="h-5 w-5" />
            </span>
            <div className="min-w-0 leading-tight">
              <span className="block text-base font-bold tracking-tight text-[#0F172A]">
                CricInsight
              </span>
              <span className="block text-[11px] font-semibold text-[#0369A1]">
                DWBI Analytics Console
              </span>
            </div>
          </Link>
        </div>

        {/* Navigation Links */}
        <div className="px-3 py-4">
          <div className="mb-2 px-2 text-[10px] font-bold tracking-wider text-[#0369A1] uppercase">
            Analytics Modules
          </div>
          <nav aria-label="Primary" className="space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active =
                item.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  aria-current={active ? "page" : undefined}
                  className={`focus-ring group flex items-center gap-3 rounded-[3px] border px-3 py-2.5 transition-all duration-150 ${
                    active
                      ? "border-[#BAE6FD] bg-[#F0F9FF] text-[#0369A1] shadow-xs"
                      : "border-transparent text-[#1E293B] hover:border-[#E2E8F0] hover:bg-[#F8FAFC]"
                  }`}
                >
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-[2px] transition-colors ${
                      active
                        ? "bg-[#0284C7] text-white"
                        : "bg-[#E2E8F0]/70 text-[#334155] group-hover:bg-[#E0F2FE] group-hover:text-[#0284C7]"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <div
                      className={`truncate text-sm font-semibold ${
                        active ? "text-[#0F172A]" : "text-[#1E293B]"
                      }`}
                    >
                      {item.label}
                    </div>
                    <div
                      className={`truncate text-[11px] ${
                        active ? "text-[#0369A1]" : "text-[#475569]"
                      }`}
                    >
                      {item.subtitle}
                    </div>
                  </div>
                </Link>
              );
            })}
          </nav>
        </div>
      </div>

      {/* Bottom Warehouse & Health Status */}
      <div className="space-y-3 border-t border-[var(--border)] bg-[#F8FAFC] p-4">
        <div
          className={`flex items-center justify-between rounded-[3px] border px-3 py-2 text-xs font-semibold ${statusConfig.bg} ${statusConfig.text}`}
        >
          <span className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className={`inline-block h-2 w-2 rounded-full ${statusConfig.dot}`}
            />
            {statusConfig.label}
          </span>
          <span className="font-mono text-[10px]">
            {process.env.NEXT_PUBLIC_API_BASE_URL || "/backend"}
          </span>
        </div>
        <div className="flex items-center gap-2 px-1 text-[11px] font-medium text-[#334155]">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#059669]" />
          <span>Data Vault 2.0 &amp; Kimball Mart</span>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile Top Bar */}
      <header className="sticky top-0 z-40 flex items-center justify-between border-b border-[var(--border)] bg-white px-4 py-3 lg:hidden">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-[3px] bg-gradient-to-br from-[#0284C7] to-[#059669] text-white">
            <Activity className="h-4 w-4" />
          </span>
          <span className="text-base font-bold text-[#0F172A]">CricInsight</span>
        </Link>
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-[2px] border px-2 py-1 text-[11px] font-semibold ${statusConfig.bg} ${statusConfig.text}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${statusConfig.dot}`} />
            {apiStatus === "online" ? "Live" : apiStatus === "offline" ? "Offline" : "…"}
          </span>
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation menu"
            className="focus-ring flex h-8 w-8 items-center justify-center rounded-[3px] border border-[var(--border)] bg-[#F8FAFC] text-[#0F172A]"
          >
            <Menu className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Mobile Drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="animate-modal-backdrop fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 flex h-full w-72 flex-col border-r border-[var(--border)] bg-white shadow-xl">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation menu"
              className="focus-ring absolute top-3.5 right-3 flex h-7 w-7 items-center justify-center rounded-[2px] border border-[var(--border)] bg-white text-[#0F172A]"
            >
              <X className="h-4 w-4" />
            </button>
            {navContent}
          </aside>
        </div>
      ) : null}

      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:w-64 lg:flex-col lg:border-r lg:border-[var(--border)]">
        {navContent}
      </aside>
    </>
  );
}
