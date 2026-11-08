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
                  {batches.map((b) => (
                    <div key={b.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <FileText className="h-3.5 w-3.5 text-blue-400 shrink-0" />
                          <span className="truncate font-mono font-medium text-slate-200">
                            {b.filename}
                          </span>
                          {b.is_synthetic ? (
                            <Badge variant="synthetic">SYNTHETIC</Badge>
                          ) : (
                            <Badge variant="emerald">REAL UPLOAD</Badge>
                          )}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-400 font-mono tabular-nums">
                          {b.parsed_count}/{b.total_lines} parsed • {b.error_lines_count} malformed •{" "}
                          {b.duplicate_count} duplicates • {formatBytes(b.file_size_bytes)}
                        </div>
                      </div>
                      <Button
                        size="icon"
                        variant="ghost"
                        title="Delete batch"
                        onClick={() => handleDeleteBatch(b.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-slate-400 hover:text-rose-400" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Search & Filter Bar */}
        <Card>
          <CardContent className="pt-5">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setPage(1);
                fetchData(1);
              }}
              className="grid gap-3 md:grid-cols-2 lg:grid-cols-6"
            >
              <div className="relative lg:col-span-2">
                <Search className="absolute left-3 top-3 h-4 w-4 text-slate-500" />
                <Input
                  className="pl-9"
                  placeholder="Search message, service, or error..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <Select value={level} onChange={(e) => { setLevel(e.target.value); setPage(1); }}>
                <option value="">All Levels</option>
                <option value="CRITICAL">CRITICAL</option>
                <option value="ERROR">ERROR</option>
                <option value="WARN">WARN</option>
                <option value="INFO">INFO</option>
                <option value="DEBUG">DEBUG</option>
              </Select>
              <Select value={service} onChange={(e) => { setService(e.target.value); setPage(1); }}>
                <option value="">All Services</option>
                {(logsResp?.services || []).map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </Select>
              <Select value={category} onChange={(e) => { setCategory(e.target.value); setPage(1); }}>
                <option value="">All Categories</option>
                {(logsResp?.categories || []).map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </Select>
              <Button type="submit" variant="secondary">
                <Filter className="h-3.5 w-3.5" /> Apply Filters
              </Button>
            </form>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400">
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-1.5">
                  <span>From:</span>
                  <input
                    type="datetime-local"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="rounded-md border border-slate-700 bg-[#070B14] px-2 py-1 text-xs text-slate-200"
                  />
                </label>
                <label className="flex items-center gap-1.5">
                  <span>To:</span>
                  <input
                    type="datetime-local"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="rounded-md border border-slate-700 bg-[#070B14] px-2 py-1 text-xs text-slate-200"
                  />
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={excludeDuplicates}
                    onChange={(e) => {
                      setExcludeDuplicates(e.target.checked);
                      setPage(1);
                    }}
                    className="rounded border-slate-700"
                  />
                  Hide duplicate fingerprints
                </label>
              </div>
              {logsResp && (
                <span className="font-mono tabular-nums">
                  {logsResp.total.toLocaleString()} matching log(s)
                </span>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Log Table */}
        <Card>
          <div className="overflow-x-auto">
            {loading ? (
              <div className="p-5 space-y-2">
                {Array.from({ length: 8 }).map((_, i) => (
                  <Skeleton key={i} className="h-10" />
                ))}
              </div>
            ) : !logsResp || logsResp.items.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-400">
                No log entries match your current filter criteria.
              </div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-800 bg-[#090E1A] text-[11px] uppercase tracking-wider text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Timestamp</th>
                    <th className="px-4 py-3">Level</th>
                    <th className="px-4 py-3">Service</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Message</th>
                    <th className="px-4 py-3 text-right">Latency</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {logsResp.items.map((log) => (
                    <tr
                      key={log.id}
                      onClick={() => setSelectedLog(log)}
                      className="cursor-pointer transition-colors hover:bg-slate-800/40"
                    >
                      <td className="whitespace-nowrap px-4 py-2.5 font-mono tabular-nums text-slate-400">
                        {formatUtc(log.timestamp)}
                      </td>
                      <td className="px-4 py-2.5">
                        <SeverityBadge severity={log.level} />
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 font-mono text-slate-200">
                        {log.service}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-slate-400">
                        {log.error_category}
                      </td>
                      <td className="max-w-md truncate px-4 py-2.5 font-mono text-slate-200">
                        {log.is_duplicate && (
                          <Badge variant="default" className="mr-1.5 text-[10px]">
                            DUP
                          </Badge>
                        )}
                        {log.is_synthetic && (
                          <Badge variant="synthetic" className="mr-1.5 text-[10px]">
                            DEMO
                          </Badge>
                        )}
                        {log.message}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono tabular-nums text-slate-400">
                        {log.latency_ms !== null ? `${log.latency_ms.toFixed(0)} ms` : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {logsResp && logsResp.total_pages > 1 && (
            <div className="flex items-center justify-between border-t border-slate-800 px-4 py-3 text-xs text-slate-400">
              <span className="font-mono tabular-nums">
                Page {logsResp.page} of {logsResp.total_pages}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="h-3.5 w-3.5" /> Prev
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page >= logsResp.total_pages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          )}
        </Card>
      </div>

      {/* Log Detail Modal */}
      <Dialog open={!!selectedLog} onOpenChange={(o) => !o && setSelectedLog(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <span className="font-mono">Log #{selectedLog?.id}</span>
              {selectedLog && <SeverityBadge severity={selectedLog.level} />}
              {selectedLog?.is_synthetic && <Badge variant="synthetic">SYNTHETIC DEMO</Badge>}
            </DialogTitle>
          </DialogHeader>
          {selectedLog && (
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-800 bg-[#070B14] p-3 font-mono">
                <div>
                  <span className="text-slate-500">Timestamp:</span>{" "}
                  <span className="text-slate-200">{formatUtc(selectedLog.timestamp)}</span>
                </div>
                <div>
                  <span className="text-slate-500">Service:</span>{" "}
                  <span className="text-slate-200">{selectedLog.service}</span>
                </div>
                <div>
                  <span className="text-slate-500">Category:</span>{" "}
                  <span className="text-slate-200">{selectedLog.error_category}</span>
                </div>
                <div>
                  <span className="text-slate-500">Status / Latency:</span>{" "}
                  <span className="text-slate-200">
                    {selectedLog.status_code ?? "—"} /{" "}
                    {selectedLog.latency_ms !== null ? `${selectedLog.latency_ms}ms` : "—"}
                  </span>
                </div>
              </div>
              <div>
                <div className="mb-1 text-slate-400 font-medium">Normalized Message Template</div>
                <pre className="whitespace-pre-wrap rounded-lg border border-slate-800 bg-[#070B14] p-3 font-mono text-[11px] text-blue-300">
                  {selectedLog.message_template}
                </pre>
              </div>
              <div>
                <div className="mb-1 text-slate-400 font-medium">Raw Log Payload</div>
                <pre className="max-h-48 overflow-y-auto whitespace-pre-wrap rounded-lg border border-slate-800 bg-[#070B14] p-3 font-mono text-[11px] text-slate-300">
                  {selectedLog.raw_line}
                </pre>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
