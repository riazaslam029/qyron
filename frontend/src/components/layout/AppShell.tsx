import React, { useEffect, useMemo, useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import {
  AlertOctagon,
  Bot,
  Command,
  FileBarChart2,
  FlaskConical,
  LayoutDashboard,
  LogOut,
  Menu,
  Radar,
  ScrollText,
  Search,
  Settings,
  ShieldCheck,
  X,
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { QyronLogo } from "@/components/QyronLogo";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

const NAV_ITEMS = [
  { to: "/dashboard", label: "Dashboard", hint: "KPIs, health & telemetry", icon: LayoutDashboard },
  { to: "/logs", label: "Log Explorer", hint: "Upload, parse & filter logs", icon: ScrollText },
  { to: "/anomalies", label: "Anomaly Center", hint: "Isolation Forest & XAI", icon: Radar },
  { to: "/incidents", label: "Incidents", hint: "DBSCAN clusters & triage", icon: AlertOctagon },
  { to: "/assistant", label: "AI Assistant", hint: "Evidence-grounded Q&A", icon: Bot },
  { to: "/reports", label: "Reports", hint: "PDF & CSV exports", icon: FileBarChart2 },
  { to: "/settings", label: "Settings", hint: "ML sensitivity & status", icon: Settings },
];

export function AppShell({
  title,
  subtitle,
  actions,
  children,
  onDemoChanged,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
  onDemoChanged?: () => void;
}) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState("");

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setPaletteOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const filteredRoutes = useMemo(() => {
    const q = paletteQuery.trim().toLowerCase();
    if (!q) return NAV_ITEMS;
    return NAV_ITEMS.filter(
      (item) =>
        item.label.toLowerCase().includes(q) || item.hint.toLowerCase().includes(q)
    );
  }, [paletteQuery]);

  const handleLoadQuickDemo = async () => {
    setDemoLoading(true);
    try {
      await api.demo.load("all");
      if (onDemoChanged) {
        onDemoChanged();
      } else {
        window.location.reload();
      }
    } finally {
      setDemoLoading(false);
    }
  };

  const SidebarContent = (
    <div className="flex h-full flex-col justify-between bg-[#080D1A] border-r border-[#1E2B4A]">
      <div>
        <Link
          to="/"
          className="flex h-16 items-center border-b border-[#1E2B4A] px-5"
        >
          <QyronLogo size="sm" showTagline />
        </Link>

        {/* Quick Jump Command Trigger (ExamGuard-inspired) */}
        <div className="px-3 pt-3">
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            className="flex w-full items-center justify-between rounded-lg border border-[#1E2B4A] bg-[#0B1120] px-3 py-2 text-xs text-slate-400 transition-colors hover:border-blue-500/40 hover:text-slate-200 cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <Search className="h-3.5 w-3.5 text-slate-500" />
              Quick jump...
            </span>
            <kbd className="inline-flex items-center gap-0.5 rounded border border-slate-700 bg-[#060A14] px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
              <Command className="h-2.5 w-2.5" />K
            </kbd>
          </button>
        </div>

        <nav className="space-y-1 p-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  cn(
                    "group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all",
                    isActive
                      ? "bg-blue-600 text-white shadow-[0_2px_0_rgb(15_23_42/0.8),0_6px_16px_-6px_rgba(59,130,246,0.55)]"
                      : "text-slate-400 hover:bg-[#111A30] hover:text-slate-100 border border-transparent"
                  )
                }
              >
                <Icon className="h-4 w-4 shrink-0 transition-transform group-hover:scale-105" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="mx-3 mt-3 rounded-xl border border-violet-500/25 bg-violet-950/15 p-3.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-violet-200">
            <FlaskConical className="h-3.5 w-3.5 text-violet-400" />
            Demo Sandbox
          </div>
          <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
            Load realistic synthetic incidents (DB, Auth, Latency, Exceptions) to test ML detection.
          </p>
          <Button
            size="sm"
            variant="violet"
            className="mt-3 w-full"
            disabled={demoLoading}
            onClick={handleLoadQuickDemo}
          >
            {demoLoading ? "Generating..." : "Load Demo Dataset"}
          </Button>
        </div>
      </div>

      <div className="border-t border-[#1E2B4A] p-3">
        <div className="flex items-center justify-between rounded-lg bg-[#0B1120] px-3 py-2.5 border border-[#1E2B4A]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-blue-600/20 border border-blue-500/35 font-mono text-xs font-bold text-blue-300">
              {(user?.full_name || "Q").slice(0, 1).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="truncate text-xs font-semibold text-slate-200">
                {user?.full_name || "Engineer"}
              </div>
              <div className="truncate text-[11px] text-slate-400">{user?.email}</div>
            </div>
          </div>
          <button
            type="button"
            title="Sign out"
            onClick={() => {
              logout();
              navigate("/auth");
            }}
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-rose-300 cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#060A14] text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block lg:w-64 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen">
        {SidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 w-64 h-full">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-4 rounded-md p-1 text-slate-400 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
            {SidebarContent}
          </div>
        </div>
      )}

      {/* Command Palette Modal */}
      {paletteOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/75 pt-[14vh] px-4 backdrop-blur-xs"
          onClick={() => setPaletteOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-xl border border-[#2D406B] bg-[#0B1120] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 border-b border-[#1E2B4A] px-4 py-3">
              <Search className="h-4 w-4 text-blue-400" />
              <input
                autoFocus
                placeholder="Jump to module (Dashboard, Log Explorer, Anomaly Center...)"
                value={paletteQuery}
                onChange={(e) => setPaletteQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && filteredRoutes[0]) {
                    navigate(filteredRoutes[0].to);
                    setPaletteOpen(false);
                    setPaletteQuery("");
                  }
                }}
                className="flex-1 bg-transparent text-sm text-white placeholder:text-slate-500 focus:outline-none"
              />
              <kbd className="rounded border border-slate-700 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
                ESC
              </kbd>
            </div>
            <div className="max-h-72 overflow-y-auto p-2 space-y-1">
              {filteredRoutes.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.to}
                    type="button"
                    onClick={() => {
                      navigate(item.to);
                      setPaletteOpen(false);
                      setPaletteQuery("");
                    }}
                    className="flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm text-slate-200 hover:bg-[#111A30] cursor-pointer"
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="h-4 w-4 text-blue-400" />
                      <span className="font-medium">{item.label}</span>
                    </span>
                    <span className="text-xs text-slate-400">{item.hint}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex flex-1 flex-col min-w-0 grid-telemetry">
        <header className="sticky top-0 z-30 flex min-h-16 flex-wrap items-center justify-between gap-3 border-b border-[#1E2B4A] bg-[#060A14]/90 px-4 py-3 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg border border-[#1E2B4A] bg-[#0B1120] p-2 text-slate-300 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="font-display text-lg font-bold tracking-tight text-white">
                  {title}
                </h1>
                <Badge variant="emerald" className="hidden sm:inline-flex">
                  <ShieldCheck className="h-3 w-3" /> Isolated Workspace
                </Badge>
              </div>
              {subtitle && <p className="text-xs text-slate-400">{subtitle}</p>}
            </div>
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
