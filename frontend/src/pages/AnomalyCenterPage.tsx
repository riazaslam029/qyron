import { useEffect, useState } from "react";
import { Info, Play, Radar, SlidersHorizontal, Sparkles } from "lucide-react";
import { api } from "@/lib/api";
import type { Anomaly, LogBatch, MLRun } from "@/lib/types";
import { formatUtc } from "@/lib/utils";
import { AppShell } from "@/components/layout/AppShell";
import { Badge, SeverityBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, Skeleton } from "@/components/ui/input";

export function AnomalyCenterPage() {
  const [runs, setRuns] = useState<MLRun[]>([]);
  const [anomalies, setAnomalies] = useState<Anomaly[]>([]);
  const [batches, setBatches] = useState<LogBatch[]>([]);
  const [selectedBatchId, setSelectedBatchId] = useState<string>("");
  const [contamination, setContamination] = useState<number>(0.12);
  const [windowMinutes, setWindowMinutes] = useState<number>(5);
  const [showOnlyAnomalies, setShowOnlyAnomalies] = useState(true);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadAll = async (onlyAnom = showOnlyAnomalies) => {
    setLoading(true);
    try {
      const [runsData, anomData, batchData] = await Promise.all([
        api.ml.runs(),
        api.ml.anomalies({ only_anomalies: onlyAnom }),
        api.logs.batches(),
      ]);
      setRuns(runsData);
      setAnomalies(anomData);
      setBatches(batchData);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll(showOnlyAnomalies);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showOnlyAnomalies]);

  const handleRunML = async () => {
    setRunning(true);
    setError(null);
    try {
      await api.ml.analyze({
        batch_id: selectedBatchId ? Number(selectedBatchId) : undefined,
        contamination,
        window_minutes: windowMinutes,
      });
      await loadAll(showOnlyAnomalies);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to run Isolation Forest pipeline.");
    } finally {
      setRunning(false);
    }
  };

  const latestRun = runs[0] || null;

  return (
    <AppShell
      title="Anomaly Detection & Explainable AI"
      subtitle="Isolation Forest time-window scoring, feature deviation attribution, and honest confidence boundaries"
      onDemoChanged={() => loadAll(showOnlyAnomalies)}
    >
      <div className="space-y-6">
        {/* ML Configuration Panel */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 text-blue-400" />
              Run Isolation Forest Pipeline
            </CardTitle>
            <CardDescription>
              Tune contamination sensitivity and aggregation window, then re-train on your logs
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 items-end">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300">Target Dataset</label>
                <Select
                  value={selectedBatchId}
                  onChange={(e) => setSelectedBatchId(e.target.value)}
                  className="w-full"
                >
                  <option value="">All Workspace Logs</option>
                  {batches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.filename} ({b.parsed_count} logs)
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="font-medium text-slate-300">Sensitivity (Contamination)</span>
                  <span className="font-mono tabular-nums text-blue-300">
                    {(contamination * 100).toFixed(0)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.03}
                  max={0.35}
                  step={0.01}
                  value={contamination}
                  onChange={(e) => setContamination(Number(e.target.value))}
                  className="w-full accent-blue-500"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300">Time Window (Minutes)</label>
                <Select
                  value={windowMinutes}
                  onChange={(e) => setWindowMinutes(Number(e.target.value))}
                  className="w-full"
                >
                  <option value={1}>1 minute</option>
                  <option value={5}>5 minutes (default)</option>
                  <option value={10}>10 minutes</option>
                  <option value={15}>15 minutes</option>
                </Select>
              </div>

              <Button onClick={handleRunML} disabled={running}>
                <Play className="h-4 w-4" />
                {running ? "Training & Scoring..." : "Execute ML Analysis"}
              </Button>
            </div>
            {error && (
              <div className="mt-3 rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-300">
                {error}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Latest Run Summary & Ground Truth Evaluation */}
        {latestRun && (
          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle className="flex items-center justify-between">
                  <span>Latest Run #{latestRun.id} — {latestRun.algorithm}</span>
                  {latestRun.is_synthetic && <Badge variant="synthetic">SYNTHETIC DEMO</Badge>}
                </CardTitle>
                <CardDescription>
                  Evaluated {latestRun.total_windows} window(s) of {latestRun.window_minutes}m •{" "}
                  Flagged {latestRun.anomalous_windows} anomalous window(s)
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <div className="flex flex-wrap gap-1.5">
                  {latestRun.feature_names.map((f) => (
                    <Badge key={f} variant="default" className="font-mono">
                      {f}
                    </Badge>
