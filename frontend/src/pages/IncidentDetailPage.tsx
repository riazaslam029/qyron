import React, { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Bot,
  Clock,
  Download,
  FileSpreadsheet,
  MessageSquarePlus,
  Sparkles,
} from "lucide-react";
import { api } from "@/lib/api";
import type { IncidentDetail } from "@/lib/types";
import { formatUtc } from "@/lib/utils";
import { AppShell } from "@/components/layout/AppShell";
import { Badge, SeverityBadge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select, Skeleton } from "@/components/ui/input";

export function IncidentDetailPage() {
  const { id } = useParams<{ id: string }>();
  const incidentId = Number(id);
  const [detail, setDetail] = useState<IncidentDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [noteText, setNoteText] = useState("");
  const [savingNote, setSavingNote] = useState(false);

  const loadDetail = async () => {
    if (!incidentId) return;
    setLoading(true);
    try {
      const res = await api.incidents.detail(incidentId);
      setDetail(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDetail();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incidentId]);

  const handleStatusChange = async (newStatus: string) => {
    if (!detail) return;
    const updated = await api.incidents.update(detail.id, { status: newStatus });
    setDetail({ ...detail, status: updated.status });
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail || !noteText.trim()) return;
    setSavingNote(true);
    try {
      const note = await api.incidents.addNote(detail.id, noteText);
      setDetail({ ...detail, notes: [note, ...detail.notes] });
      setNoteText("");
    } finally {
      setSavingNote(false);
    }
  };

  return (
    <AppShell
      title={detail ? `${detail.incident_uid} — Investigation` : "Incident Details"}
      subtitle={detail?.title}
      actions={
        detail && (
          <>
            <Button size="sm" variant="outline" asChild>
              <Link to="/incidents">
                <ArrowLeft className="h-3.5 w-3.5" /> Back
              </Link>
            </Button>
            <Button size="sm" variant="violet" asChild>
              <Link to={`/assistant?incidentId=${detail.id}`}>
                <Bot className="h-3.5 w-3.5" /> Ask AI Assistant
              </Link>
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => api.reports.downloadIncidentPdf(detail.id, detail.incident_uid)}
            >
              <Download className="h-3.5 w-3.5" /> PDF
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => api.reports.downloadIncidentCsv(detail.id, detail.incident_uid)}
            >
              <FileSpreadsheet className="h-3.5 w-3.5" /> CSV
            </Button>
          </>
        )
      }
    >
      {loading || !detail ? (
        <div className="space-y-4">
          <Skeleton className="h-32" />
          <Skeleton className="h-64" />
        </div>
      ) : (
        <div className="space-y-6">
          {/* Header Overview */}
          <Card>
            <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5">
              <div className="space-y-2 max-w-3xl">
                <div className="flex flex-wrap items-center gap-2">
                  <SeverityBadge severity={detail.severity} />
                  <StatusBadge status={detail.status} />
                  <Badge variant="blue" className="font-mono">
                    {detail.primary_service}
                  </Badge>
                  <Badge variant="default">{detail.error_category}</Badge>
                  {detail.is_synthetic && <Badge variant="synthetic">SYNTHETIC DEMO</Badge>}
                </div>
                <p className="text-sm text-slate-200">{detail.summary}</p>
                <div className="font-mono text-xs text-slate-400 tabular-nums">
                  {formatUtc(detail.started_at)} → {formatUtc(detail.ended_at)} •{" "}
                  {detail.log_count} clustered log(s) • Peak anomaly score {detail.anomaly_score.toFixed(2)}
                </div>
              </div>

              <div className="space-y-1.5 min-w-44">
                <label className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  Incident Status
                </label>
                <Select
                  value={detail.status}
                  onChange={(e) => handleStatusChange(e.target.value)}
                  className="w-full"
                >
                  <option value="New">New</option>
                  <option value="Investigating">Investigating</option>
                  <option value="Resolved">Resolved</option>
                  <option value="False Positive">False Positive</option>
                </Select>
              </div>
            </CardContent>
          </Card>

          <div className="grid gap-6 lg:grid-cols-3">
            {/* Timeline + Root Cause Hypotheses */}
            <div className="space-y-6 lg:col-span-2">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-violet-400" />
                    Evidence-Based Root Cause Hypotheses
                  </CardTitle>
                  <CardDescription>
                    Ranked possibilities derived from clustered logs—explicitly separated from confirmed facts
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {detail.root_cause_hypotheses.map((h, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-slate-800 bg-[#070B14] p-4 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-white">{h.hypothesis}</span>
                        <Badge variant="amber">{h.confidence} confidence</Badge>
                      </div>
                      <ul className="list-disc pl-5 space-y-1 text-xs text-slate-300">
                        {h.supporting_evidence.map((ev, i) => (
                          <li key={i}>{ev}</li>
                        ))}
                      </ul>
                      <p className="rounded-md border border-amber-500/20 bg-amber-500/5 px-3 py-2 text-[11px] text-amber-200/90">
                        <strong>Limitation:</strong> {h.limitations}
                      </p>
                    </div>
                  ))}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Clock className="h-4 w-4 text-blue-400" />
                    Incident Timeline
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3 border-l border-slate-800 pl-4 ml-2">
                    {detail.timeline_events.map((ev, i) => (
                      <div key={i} className="relative">
                        <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-blue-500 ring-4 ring-[#0D1322]" />
                        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-slate-400">
                          <span>{formatUtc(ev.timestamp)}</span>
                          <SeverityBadge severity={ev.level} />
                          <span>Log #{ev.log_id}</span>
                        </div>
                        <p className="mt-1 text-xs text-slate-200">{ev.event}</p>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Related Log Entries ({detail.related_logs.length})</CardTitle>
                </CardHeader>
                <CardContent className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-800 text-[11px] text-slate-400">
                      <tr>
                        <th className="py-2 pr-3">ID</th>
                        <th className="py-2 pr-3">Timestamp</th>
                        <th className="py-2 pr-3">Level</th>
                        <th className="py-2">Message</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60 font-mono text-[11px]">
                      {detail.related_logs.slice(0, 40).map((l) => (
                        <tr key={l.id}>
                          <td className="py-2 pr-3 text-slate-500">#{l.id}</td>
                          <td className="py-2 pr-3 whitespace-nowrap text-slate-400 tabular-nums">
                            {formatUtc(l.timestamp)}
                          </td>
                          <td className="py-2 pr-3">
                            <SeverityBadge severity={l.level} />
                          </td>
                          <td className="py-2 text-slate-200 break-all">{l.message}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </CardContent>
              </Card>
            </div>

            {/* Investigation Notes */}
            <div className="space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <MessageSquarePlus className="h-4 w-4 text-emerald-400" />
                    Investigation Notes
                  </CardTitle>
                  <CardDescription>Record triage findings and remediation actions</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <form onSubmit={handleAddNote} className="space-y-2.5">
                    <Input
                      placeholder="Add evidence observation or mitigation note..."
                      value={noteText}
                      onChange={(e) => setNoteText(e.target.value)}
                    />
                    <Button type="submit" size="sm" className="w-full" disabled={savingNote}>
                      {savingNote ? "Saving..." : "Add Investigation Note"}
                    </Button>
                  </form>

                  <div className="space-y-2.5 pt-2">
                    {detail.notes.length === 0 ? (
                      <p className="text-xs text-slate-500">No investigation notes recorded yet.</p>
                    ) : (
                      detail.notes.map((n) => (
                        <div
                          key={n.id}
                          className="rounded-lg border border-slate-800 bg-[#070B14] p-3 text-xs"
                        >
                          <div className="flex justify-between text-[11px] text-slate-400">
                            <span className="font-semibold text-slate-200">{n.author_name}</span>
                            <span className="font-mono">{formatUtc(n.created_at)}</span>
                          </div>
                          <p className="mt-1.5 text-slate-300 leading-relaxed">{n.content}</p>
                        </div>
                      ))
                    )}
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
