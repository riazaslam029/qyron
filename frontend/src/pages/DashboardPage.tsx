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

            <Card>
              <CardHeader className="pb-1">
                <CardDescription className="flex items-center justify-between">
                  <span>Warnings</span>
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="font-mono text-2xl font-bold tabular-nums text-amber-400">
                  {data.warning_count.toLocaleString()}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-1">
                <CardDescription className="flex items-center justify-between">
                  <span>ML Anomalies</span>
                  <Radar className="h-3.5 w-3.5 text-violet-400" />
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="font-mono text-2xl font-bold tabular-nums text-violet-300">
                  {data.detected_anomalies}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-1">
                <CardDescription className="flex items-center justify-between">
                  <span>Active Incidents</span>
                  <Activity className="h-3.5 w-3.5 text-rose-400" />
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="font-mono text-2xl font-bold tabular-nums text-white">
                  {data.active_incidents}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-1">
                <CardDescription className="flex items-center justify-between">
                  <span>System Health</span>
                  <HeartPulse className={`h-3.5 w-3.5 ${healthColor}`} />
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className={`font-mono text-xl font-bold tabular-nums ${healthColor}`}>
                  {data.health_status}{" "}
                  <span className="text-xs font-normal text-slate-400">({data.health_score}%)</span>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Empty State if zero logs */}
          {data.total_logs === 0 ? (
            <Card className="p-10 text-center">
              <FlaskConical className="mx-auto h-10 w-10 text-violet-400 mb-3" />
              <h2 className="font-display text-lg font-bold text-white">
                No Log Data Ingested Yet
              </h2>
              <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">
                Upload a CSV, JSON, TXT, or server `.log` file, or load a synthetic demo scenario to
                run Isolation Forest anomaly detection and incident clustering.
              </p>
              <div className="mt-6 flex justify-center gap-3">
                <Button variant="violet" onClick={handleDemoLoad} disabled={actionBusy}>
                  <FlaskConical className="h-4 w-4" /> Load Synthetic Demo
                </Button>
                <Button variant="secondary" asChild>
                  <Link to="/logs">
                    <UploadCloud className="h-4 w-4" /> Upload Log File
                  </Link>
                </Button>
              </div>
            </Card>
          ) : (
            <>
              {/* Charts Row */}
              <div className="grid gap-4 lg:grid-cols-3">
                <Card className="lg:col-span-2">
                  <CardHeader>
                    <CardTitle>Log Activity & Errors Over Time</CardTitle>
                    <CardDescription>
                      5-minute bucketed telemetry volume vs error spikes
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="h-72">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={data.activity_over_time}>
                        <defs>
                          <linearGradient id="totalGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.35} />
                            <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                          </linearGradient>
                          <linearGradient id="errGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.45} />
                            <stop offset="95%" stopColor="#f43f5e" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                        <XAxis dataKey="bucket" tick={{ fill: "#94a3b8", fontSize: 11 }} />
                        <YAxis tick={{ fill: "#94a3b8", fontSize: 11 }} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: "#0d1322",
                            borderColor: "#1e293b",
                            fontSize: "12px",
                          }}
                        />
                        <Area
                          type="monotone"
                          dataKey="total"
                          name="Total Logs"
                          stroke="#3b82f6"
                          fill="url(#totalGrad)"
                        />
                        <Area
                          type="monotone"
                          dataKey="errors"
                          name="Errors/Critical"
                          stroke="#f43f5e"
                          fill="url(#errGrad)"
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Severity Distribution</CardTitle>
                    <CardDescription>Log counts by normalized severity level</CardDescription>
                  </CardHeader>
                  <CardContent className="h-72">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={data.severity_distribution} layout="vertical">
                        <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                        <XAxis type="number" tick={{ fill: "#94a3b8", fontSize: 11 }} />
                        <YAxis
                          dataKey="name"
                          type="category"
                          width={75}
                          tick={{ fill: "#cbd5e1", fontSize: 11 }}
                        />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: "#0d1322",
                            borderColor: "#1e293b",
                            fontSize: "12px",
                          }}
                        />
                        <Bar dataKey="count" radius={[0, 4, 4, 0]}>
                          {data.severity_distribution.map((entry) => (
                            <Cell
                              key={entry.name}
                              fill={LEVEL_COLORS[entry.name] || "#64748b"}
                            />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </CardContent>
                </Card>
              </div>

              {/* Error Distribution + Recent Incidents */}
              <div className="grid gap-4 lg:grid-cols-3">
                <Card>
                  <CardHeader>
                    <CardTitle>Error Categories</CardTitle>
                    <CardDescription>Automated classification of warnings & errors</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {data.error_distribution.length === 0 ? (
                      <p className="text-xs text-slate-400">No warnings or errors detected.</p>
                    ) : (
                      data.error_distribution.map((item) => {
                        const maxVal = data.error_distribution[0]?.count || 1;
                        const pct = Math.round((item.count / maxVal) * 100);
                        return (
                          <div key={item.name} className="space-y-1">
                            <div className="flex justify-between text-xs">
                              <span className="text-slate-300">{item.name}</span>
                              <span className="font-mono tabular-nums text-slate-400">
                                {item.count}
                              </span>
                            </div>
                            <div className="h-1.5 rounded-full bg-slate-800">
                              <div
                                className="h-1.5 rounded-full bg-violet-500"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })
                    )}
                  </CardContent>
                </Card>

                <Card className="lg:col-span-2">
                  <CardHeader className="flex flex-row items-center justify-between">
                    <div>
                      <CardTitle>Recent Incidents</CardTitle>
                      <CardDescription>Grouped anomalous clusters via TF-IDF + DBSCAN</CardDescription>
                    </div>
                    <Button asChild variant="ghost" size="sm">
                      <Link to="/incidents">View All</Link>
                    </Button>
                  </CardHeader>
                  <CardContent>
                    {data.recent_incidents.length === 0 ? (
                      <p className="text-xs text-slate-400 py-4">
                        No incidents grouped yet. Run the Anomaly Engine or load a scenario with errors.
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-800/80">
                        {data.recent_incidents.map((inc) => (
                          <Link
                            key={inc.id}
                            to={`/incidents/${inc.id}`}
                            className="flex flex-wrap items-center justify-between gap-2 py-3 hover:bg-slate-800/30 px-2 rounded-lg transition-colors"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-mono text-xs text-blue-300">
                                  {inc.incident_uid}
                                </span>
                                <SeverityBadge severity={inc.severity} />
                                <StatusBadge status={inc.status} />
                                {inc.is_synthetic && <Badge variant="synthetic">SYNTHETIC</Badge>}
                              </div>
                              <p className="mt-1 truncate text-sm font-medium text-slate-200">
                                {inc.title}
                              </p>
                            </div>
                            <div className="text-right text-xs text-slate-400 font-mono tabular-nums">
                              <div>{inc.log_count} logs</div>
                              <div>{formatUtc(inc.started_at)}</div>
                            </div>
                          </Link>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>
            </>
          )}
        </div>
      )}
    </AppShell>
  );
}
