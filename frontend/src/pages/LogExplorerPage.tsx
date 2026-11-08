import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Filter,
  Search,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { api, ApiError } from "@/lib/api";
import type { LogBatch, LogEntry, PaginatedLogsResponse, UploadResponse } from "@/lib/types";
import { formatBytes, formatUtc } from "@/lib/utils";
import { AppShell } from "@/components/layout/AppShell";
import { Badge, SeverityBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input, Select, Skeleton } from "@/components/ui/input";

export function LogExplorerPage() {
  const [logsResp, setLogsResp] = useState<PaginatedLogsResponse | null>(null);
  const [batches, setBatches] = useState<LogBatch[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [level, setLevel] = useState("");
  const [service, setService] = useState("");
  const [category, setCategory] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [excludeDuplicates, setExcludeDuplicates] = useState(false);
  const [page, setPage] = useState(1);

  const [uploading, setUploading] = useState(false);
  const [uploadResult, setUploadResult] = useState<UploadResponse | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [selectedLog, setSelectedLog] = useState<LogEntry | null>(null);

  const fetchData = async (targetPage = page) => {
    setLoading(true);
    try {
      const [logsData, batchData] = await Promise.all([
        api.logs.list({
          search: search || undefined,
          level: level || undefined,
          service: service || undefined,
          error_category: category || undefined,
          start_date: startDate ? new Date(startDate).toISOString() : undefined,
          end_date: endDate ? new Date(endDate).toISOString() : undefined,
          exclude_duplicates: excludeDuplicates,
          page: targetPage,
          page_size: 25,
        }),
        api.logs.batches(),
      ]);
      setLogsResp(logsData);
      setBatches(batchData);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData(page);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, level, service, category, excludeDuplicates]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setUploadError(null);
    setUploadResult(null);
    try {
      const res = await api.logs.upload(file, true);
      setUploadResult(res);
      setPage(1);
      await fetchData(1);
    } catch (err) {
      if (err instanceof ApiError) {
        setUploadError(err.message);
      } else {
        setUploadError("Upload failed.");
      }
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const handleDeleteBatch = async (id: number) => {
    await api.logs.deleteBatch(id);
    await fetchData(1);
  };

  return (
    <AppShell
      title="Smart Log Analyzer & Explorer"
      subtitle="Upload CSV, JSON, TXT, or standard server logs with automatic parsing, deduplication, and search"
      onDemoChanged={() => fetchData(1)}
      actions={
        <Button size="sm" variant="secondary" onClick={() => api.reports.downloadLogsCsv()}>
          <Download className="h-3.5 w-3.5" /> Export CSV
        </Button>
      }
    >
      <div className="space-y-6">
        {/* Upload & Batches Row */}
        <div className="grid gap-4 lg:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle>Ingest Log File</CardTitle>
              <CardDescription>
                Supports CSV, JSON, JSONL, TXT, and `.log` (max 10 MB). Runs Isolation Forest automatically.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-slate-700 bg-[#070B14] px-4 py-6 text-center transition-colors hover:border-blue-500/60 hover:bg-slate-900/60">
                <UploadCloud className="h-7 w-7 text-blue-400 mb-2" />
                <span className="text-sm font-medium text-slate-200">
                  {uploading ? "Parsing & Running ML Pipeline..." : "Click to choose log file"}
                </span>
                <span className="mt-1 text-xs text-slate-500">
                  UTF-8 text only • Executables & binaries rejected
                </span>
                <input
                  type="file"
                  accept=".csv,.json,.jsonl,.txt,.log"
                  className="hidden"
                  onChange={handleUpload}
                  disabled={uploading}
                />
              </label>

              {uploadError && (
                <div className="mt-3 flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-300">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{uploadError}</span>
                </div>
              )}

              {uploadResult && (
                <div className="mt-3 space-y-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-200">
                  <div className="flex items-center gap-1.5 font-semibold">
                    <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    Ingested {uploadResult.batch.parsed_count} logs ({uploadResult.batch.duplicate_count} duplicates flagged)
                  </div>
                  <div className="text-slate-300">
                    ML found {uploadResult.anomalies_detected} anomalous window(s) and grouped{" "}
                    {uploadResult.incidents_created} incident(s).
                  </div>
                  {uploadResult.batch.validation_warnings.length > 0 && (
                    <div className="mt-1 text-[11px] text-amber-300">
                      Warnings: {uploadResult.batch.validation_warnings.slice(0, 2).join(" ")}
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Ingested Batches ({batches.length})</CardTitle>
              <CardDescription>
                Real uploads vs synthetic demo batches in your isolated workspace
              </CardDescription>
            </CardHeader>
            <CardContent>
              {batches.length === 0 ? (
                <p className="text-xs text-slate-400 py-6 text-center">
                  No log batches uploaded yet.
                </p>
              ) : (
                <div className="max-h-48 overflow-y-auto divide-y divide-slate-800/80">
