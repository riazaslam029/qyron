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
