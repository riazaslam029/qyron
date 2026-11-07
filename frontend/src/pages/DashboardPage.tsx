import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  FlaskConical,
  HeartPulse,
  Radar,
  RefreshCw,
  ScrollText,
  Trash2,
  UploadCloud,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api } from "@/lib/api";
import type { DashboardOverview } from "@/lib/types";
import { formatUtc } from "@/lib/utils";
import { AppShell } from "@/components/layout/AppShell";
import { Badge, SeverityBadge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, Skeleton } from "@/components/ui/input";

const LEVEL_COLORS: Record<string, string> = {
  CRITICAL: "#f43f5e",
  ERROR: "#fb7185",
  WARN: "#f59e0b",
  INFO: "#3b82f6",
  DEBUG: "#64748b",
};

export function DashboardPage() {
  const [data, setData] = useState<DashboardOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [scenario, setScenario] = useState("all");
  const [actionBusy, setActionBusy] = useState(false);

  const loadOverview = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.dashboard.overview();
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load dashboard metrics.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOverview();
  }, []);

  const handleDemoLoad = async () => {
    setActionBusy(true);
    try {
      await api.demo.load(scenario);
      await loadOverview();
    } finally {
      setActionBusy(false);
    }
  };

  const handleClearDemo = async () => {
    setActionBusy(true);
    try {
      await api.demo.clear();
      await loadOverview();
    } finally {
      setActionBusy(false);
    }
  };

  const healthColor =
    data?.health_status === "Healthy"
      ? "text-emerald-400"
      : data?.health_status === "Degraded"
      ? "text-amber-400"
      : data?.health_status === "Critical"
      ? "text-rose-400"
      : "text-slate-400";

  return (
    <AppShell
      title="Intelligence Dashboard"
      subtitle="Real-time metrics computed directly from ingested logs, Isolation Forest runs, and active incidents"
      onDemoChanged={loadOverview}
      actions={
        <>
          <Select
            aria-label="Demo scenario"
            value={scenario}
            onChange={(e) => setScenario(e.target.value)}
            className="h-9 text-xs"
          >
            <option value="all">Scenario: Full Production Suite</option>
            <option value="normal">Scenario: Normal Activity</option>
            <option value="db_errors">Scenario: DB Connection Exhaustion</option>
            <option value="auth_failures">Scenario: Auth Failure Spike</option>
            <option value="api_latency">Scenario: API Latency Degradation</option>
            <option value="app_exceptions">Scenario: App Exception Storm</option>
          </Select>
          <Button size="sm" variant="violet" onClick={handleDemoLoad} disabled={actionBusy}>
            <FlaskConical className="h-3.5 w-3.5" />
            {actionBusy ? "Running..." : "Load Demo"}
          </Button>
          <Button size="sm" variant="secondary" asChild>
            <Link to="/logs">
              <UploadCloud className="h-3.5 w-3.5" /> Upload Logs
            </Link>
          </Button>
        </>
      }
    >
      {error ? (
        <Card className="border-rose-500/40 p-6">
          <div className="flex items-center justify-between">
            <p className="text-sm text-rose-300">{error}</p>
            <Button size="sm" variant="outline" onClick={loadOverview}>
              <RefreshCw className="h-3.5 w-3.5" /> Retry
            </Button>
          </div>
        </Card>
      ) : loading || !data ? (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-28" />
            ))}
          </div>
          <div className="grid gap-4 lg:grid-cols-3">
            <Skeleton className="h-72 lg:col-span-2" />
            <Skeleton className="h-72" />
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Synthetic vs Real Data Transparency Banner */}
          {data.total_logs > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#0D1322] px-4 py-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-slate-400">Data Provenance:</span>
                {data.real_logs_count > 0 && (
                  <Badge variant="emerald" className="tabular-nums">
                    LIVE UPLOAD: {data.real_logs_count.toLocaleString()} logs
                  </Badge>
                )}
                {data.synthetic_logs_count > 0 && (
                  <Badge variant="synthetic" className="tabular-nums">
                    SYNTHETIC DEMO: {data.synthetic_logs_count.toLocaleString()} logs
                  </Badge>
                )}
              </div>
              {data.synthetic_logs_count > 0 && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 text-xs text-slate-400 hover:text-rose-300"
                  onClick={handleClearDemo}
                  disabled={actionBusy}
                >
                  <Trash2 className="h-3 w-3" /> Clear Demo Data
                </Button>
              )}
            </div>
          )}

          {/* KPI Grid */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            <Card>
              <CardHeader className="pb-1">
                <CardDescription className="flex items-center justify-between">
                  <span>Processed Logs</span>
                  <ScrollText className="h-3.5 w-3.5 text-blue-400" />
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="font-mono text-2xl font-bold tabular-nums text-white">
                  {data.total_logs.toLocaleString()}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-1">
                <CardDescription className="flex items-center justify-between">
                  <span>Errors & Critical</span>
                  <AlertOctagon className="h-3.5 w-3.5 text-rose-400" />
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="font-mono text-2xl font-bold tabular-nums text-rose-400">
                  {data.error_count.toLocaleString()}
                </div>
              </CardContent>
            </Card>

