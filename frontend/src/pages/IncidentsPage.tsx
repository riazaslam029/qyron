import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertOctagon, ArrowRight, Search } from "lucide-react";
import { api } from "@/lib/api";
import type { Incident } from "@/lib/types";
import { formatUtc } from "@/lib/utils";
import { AppShell } from "@/components/layout/AppShell";
import { Badge, SeverityBadge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Select, Skeleton } from "@/components/ui/input";

export function IncidentsPage() {
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("");
  const [severityFilter, setSeverityFilter] = useState("");
  const [search, setSearch] = useState("");

  const loadIncidents = async () => {
    setLoading(true);
    try {
      const res = await api.incidents.list({
        status: statusFilter || undefined,
        severity: severityFilter || undefined,
        search: search || undefined,
      });
      setIncidents(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadIncidents();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter, severityFilter]);

  return (
    <AppShell
      title="Incident Intelligence"
      subtitle="Anomalous log clusters grouped via TF-IDF similarity and DBSCAN temporal proximity"
      onDemoChanged={loadIncidents}
    >
      <div className="space-y-5">
        <Card>
          <CardContent className="pt-5">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                loadIncidents();
              }}
              className="grid gap-3 md:grid-cols-4"
            >
              <div className="relative md:col-span-2">
                <Search className="absolute left-3 top-3 h-4 w-4 text-slate-500" />
                <Input
                  className="pl-9"
                  placeholder="Search by incident UID, service, or title..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                <option value="">All Statuses</option>
                <option value="New">New</option>
                <option value="Investigating">Investigating</option>
                <option value="Resolved">Resolved</option>
                <option value="False Positive">False Positive</option>
              </Select>
              <Select value={severityFilter} onChange={(e) => setSeverityFilter(e.target.value)}>
                <option value="">All Severities</option>
                <option value="Critical">Critical</option>
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </Select>
            </form>
          </CardContent>
        </Card>

        {loading ? (
          <div className="space-y-3">
            <Skeleton className="h-24" />
            <Skeleton className="h-24" />
            <Skeleton className="h-24" />
          </div>
        ) : incidents.length === 0 ? (
          <Card className="p-10 text-center">
            <AlertOctagon className="mx-auto h-9 w-9 text-slate-500 mb-3" />
            <p className="text-sm text-slate-300">No incidents found matching these filters.</p>
            <p className="mt-1 text-xs text-slate-500">
              Upload logs or load a Demo Scenario to generate ML-grouped incidents.
            </p>
          </Card>
        ) : (
          <div className="space-y-3">
            {incidents.map((inc) => (
              <Card key={inc.id} className="transition-colors hover:border-slate-700">
                <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-blue-400">
                        {inc.incident_uid}
                      </span>
                      <SeverityBadge severity={inc.severity} />
                      <StatusBadge status={inc.status} />
                      <Badge variant="default" className="font-mono">
                        {inc.primary_service}
                      </Badge>
                      <Badge variant="blue">{inc.error_category}</Badge>
                      {inc.is_synthetic && <Badge variant="synthetic">SYNTHETIC DEMO</Badge>}
                    </div>
                    <h3 className="text-sm font-semibold text-white truncate">{inc.title}</h3>
                    <p className="text-xs text-slate-400 line-clamp-2">{inc.summary}</p>
                  </div>

                  <div className="flex items-center gap-4">
                    <div className="text-right font-mono text-xs text-slate-400 tabular-nums">
                      <div className="text-slate-200 font-semibold">{inc.log_count} logs</div>
                      <div>Score {inc.anomaly_score.toFixed(2)}</div>
                      <div>{formatUtc(inc.started_at)}</div>
                    </div>
                    <Button asChild size="sm" variant="secondary">
                      <Link to={`/incidents/${inc.id}`}>
                        Investigate <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </Button>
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
