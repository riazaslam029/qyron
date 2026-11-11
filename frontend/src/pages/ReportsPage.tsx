import { useEffect, useState } from "react";
import { Download, FileBarChart2, FileSpreadsheet } from "lucide-react";
import { api } from "@/lib/api";
import type { Incident } from "@/lib/types";
import { formatUtc } from "@/lib/utils";
import { AppShell } from "@/components/layout/AppShell";
import { Badge, SeverityBadge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/input";

export function ReportsPage() {
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const data = await api.incidents.list();
      setIncidents(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  return (
    <AppShell
      title="Reports & Evidence Exports"
      subtitle="Generate audit-ready PDF postmortems and raw CSV evidence bundles"
      onDemoChanged={load}
    >
      <div className="space-y-6">
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FileBarChart2 className="h-4 w-4 text-blue-400" />
                Executive Platform Summary (PDF)
              </CardTitle>
              <CardDescription>
                High-level overview of total log volume, error counts, ML anomalies, and active incidents.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button onClick={() => api.reports.downloadSummaryPdf()}>
                <Download className="h-4 w-4" /> Download Executive PDF
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FileSpreadsheet className="h-4 w-4 text-emerald-400" />
                Normalized Workspace Logs (CSV)
              </CardTitle>
              <CardDescription>
                Export parsed log records with timestamps, severity, error categories, and deduplication flags.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button variant="secondary" onClick={() => api.reports.downloadLogsCsv()}>
                <Download className="h-4 w-4" /> Export All Logs CSV
              </Button>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Per-Incident Investigation Reports</CardTitle>
            <CardDescription>
              Includes anomaly scores, timelines, supporting logs, hypotheses, and investigation notes
            </CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="space-y-2">
                <Skeleton className="h-14" />
                <Skeleton className="h-14" />
              </div>
            ) : incidents.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">
                No incidents available for export yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-800/80">
                {incidents.map((inc) => (
                  <div
                    key={inc.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs text-blue-300">{inc.incident_uid}</span>
                        <SeverityBadge severity={inc.severity} />
                        <StatusBadge status={inc.status} />
                        {inc.is_synthetic && <Badge variant="synthetic">SYNTHETIC</Badge>}
                      </div>
                      <div className="mt-1 truncate text-sm font-medium text-slate-200">
                        {inc.title}
                      </div>
                      <div className="font-mono text-[11px] text-slate-500">
                        {formatUtc(inc.started_at)} • {inc.log_count} events
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => api.reports.downloadIncidentPdf(inc.id, inc.incident_uid)}
                      >
                        <Download className="h-3.5 w-3.5" /> PDF
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => api.reports.downloadIncidentCsv(inc.id, inc.incident_uid)}
                      >
                        <FileSpreadsheet className="h-3.5 w-3.5" /> CSV
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
