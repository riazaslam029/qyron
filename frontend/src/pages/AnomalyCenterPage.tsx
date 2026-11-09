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
                  ))}
                </div>
                {latestRun.model_notes && (
                  <div className="flex items-start gap-2 rounded-lg border border-slate-800 bg-[#070B14] p-3 text-slate-300">
                    <Info className="h-4 w-4 shrink-0 text-blue-400 mt-0.5" />
                    <span>{latestRun.model_notes}</span>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Ground-Truth Evaluation</CardTitle>
                <CardDescription>Computed only when labeled data is provided</CardDescription>
              </CardHeader>
              <CardContent>
                {latestRun.evaluation_metrics ? (
                  <div className="space-y-2 text-xs">
                    <div className="grid grid-cols-2 gap-2 font-mono tabular-nums">
                      <div className="rounded-lg bg-[#070B14] p-2.5 border border-slate-800">
                        <div className="text-slate-400">Precision</div>
                        <div className="text-base font-bold text-emerald-400">
                          {(latestRun.evaluation_metrics.precision * 100).toFixed(1)}%
                        </div>
                      </div>
                      <div className="rounded-lg bg-[#070B14] p-2.5 border border-slate-800">
                        <div className="text-slate-400">Recall</div>
                        <div className="text-base font-bold text-blue-400">
                          {(latestRun.evaluation_metrics.recall * 100).toFixed(1)}%
                        </div>
                      </div>
                      <div className="rounded-lg bg-[#070B14] p-2.5 border border-slate-800">
                        <div className="text-slate-400">F1 Score</div>
                        <div className="text-base font-bold text-violet-300">
                          {(latestRun.evaluation_metrics.f1_score * 100).toFixed(1)}%
                        </div>
                      </div>
                      <div className="rounded-lg bg-[#070B14] p-2.5 border border-slate-800">
                        <div className="text-slate-400">ROC AUC</div>
                        <div className="text-base font-bold text-white">
                          {latestRun.evaluation_metrics.roc_auc ?? "N/A"}
                        </div>
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-400">
                      {latestRun.evaluation_metrics.note}
                    </p>
                  </div>
                ) : (
                  <p className="text-xs text-slate-400 leading-relaxed">
                    No ground-truth <code className="text-slate-300">is_anomaly</code> labels were
                    present in this dataset. Unsupervised Isolation Forest scores cannot report
                    verified accuracy without labels.
                  </p>
                )}
              </CardContent>
            </Card>
          </div>
        )}

        {/* Filter Toggle */}
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-white flex items-center gap-2">
            <Radar className="h-4 w-4 text-violet-400" />
            Explainable Window Findings ({anomalies.length})
          </h2>
          <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={showOnlyAnomalies}
              onChange={(e) => setShowOnlyAnomalies(e.target.checked)}
            />
            Show anomalous windows only
          </label>
        </div>

        {/* Anomaly Cards */}
        {loading ? (
          <div className="space-y-4">
            <Skeleton className="h-48" />
            <Skeleton className="h-48" />
          </div>
        ) : anomalies.length === 0 ? (
          <Card className="p-10 text-center text-sm text-slate-400">
            No anomalous time windows detected under the current settings.
          </Card>
        ) : (
          <div className="space-y-4">
            {anomalies.map((anom) => (
              <Card key={anom.id} className="border-slate-800/90">
                <CardHeader>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="blue" className="font-mono tabular-nums">
                        {formatUtc(anom.window_start)}
                      </Badge>
                      <SeverityBadge severity={anom.severity} />
                      <Badge variant={anom.is_anomaly ? "rose" : "emerald"} className="font-mono tabular-nums">
                        Risk Score: {anom.anomaly_score.toFixed(2)} / 1.00
                      </Badge>
                      {anom.is_synthetic && <Badge variant="synthetic">SYNTHETIC DEMO</Badge>}
                    </div>
                    <span className="font-mono text-[11px] text-slate-500">
                      raw decision_fn: {anom.raw_iforest_score.toFixed(4)}
                    </span>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <p className="text-sm text-slate-200 leading-relaxed">
                    {anom.explanation_summary}
                  </p>

                  {/* Feature Contributions */}
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {anom.feature_contributions.slice(0, 6).map((fc) => (
                      <div
                        key={fc.feature}
                        className="rounded-lg border border-slate-800 bg-[#070B14] p-3 text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-medium text-slate-300">{fc.label}</span>
                          <span
                            className={`font-mono tabular-nums ${
                              fc.direction === "elevated"
                                ? "text-rose-400"
                                : fc.direction === "depressed"
                                ? "text-amber-300"
                                : "text-slate-400"
                            }`}
                          >
                            {fc.z_score >= 0 ? `+${fc.z_score}σ` : `${fc.z_score}σ`}
                          </span>
                        </div>
                        <div className="mt-1 flex justify-between font-mono text-[11px] text-slate-400 tabular-nums">
                          <span>Now: {fc.current_value}</span>
                          <span>Baseline avg: {fc.baseline_mean}</span>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Sample Evidence Logs */}
                  {anom.sample_logs.length > 0 && (
                    <div className="rounded-lg border border-slate-800 bg-[#070B14] p-3">
                      <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        Representative Log Evidence ({anom.related_log_ids.length} events in window)
                      </div>
                      <div className="space-y-1 font-mono text-[11px]">
                        {anom.sample_logs.slice(0, 4).map((l) => (
                          <div key={l.id} className="truncate text-slate-300">
                            <span className="text-slate-500">#{l.id}</span>{" "}
                            <span className={l.level === "ERROR" || l.level === "CRITICAL" ? "text-rose-400" : "text-blue-300"}>
                              [{l.level}]
                            </span>{" "}
                            <span className="text-slate-400">{l.service}:</span> {l.message}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Confidence Limitations */}
                  <div className="flex items-start gap-2 rounded-lg border border-amber-500/20 bg-amber-500/5 px-3 py-2 text-[11px] text-amber-200/90">
                    <Sparkles className="h-3.5 w-3.5 shrink-0 mt-0.5 text-amber-400" />
                    <span>
                      <strong>Confidence & Limitations:</strong> {anom.confidence_limitations}
                    </span>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
