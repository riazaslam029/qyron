import type {
  Anomaly,
  AssistantMessage,
  AuthResponse,
  DashboardOverview,
  Incident,
  IncidentDetail,
  IncidentNote,
  LogBatch,
  MLAnalyzeResponse,
  MLRun,
  PaginatedLogsResponse,
  SettingsView,
  UploadResponse,
  User,
} from "./types";

const API_BASE = (import.meta.env.VITE_API_URL || "http://localhost:8000").replace(/\/$/, "");
const TOKEN_KEY = "qyron_access_token";

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export class ApiError extends Error {
  status: number;
  detail: unknown;
  constructor(message: string, status: number, detail?: unknown) {
    super(message);
    this.status = status;
    this.detail = detail;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(options.headers || {});
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  if (!(options.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (!res.ok) {
    let payload: Record<string, unknown> = {};
    try {
      payload = await res.json();
    } catch {
      // ignore
    }
    const detail = payload.detail;
    const msg =
      typeof detail === "string"
        ? detail
        : typeof detail === "object" && detail !== null && "message" in detail
        ? String((detail as { message: unknown }).message)
        : `Request failed (${res.status})`;
    throw new ApiError(msg, res.status, detail);
  }

  return res.json() as Promise<T>;
}

async function downloadBlob(path: string, filename: string): Promise<void> {
  const token = getStoredToken();
  const res = await fetch(`${API_BASE}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    throw new ApiError(`Download failed (${res.status})`, res.status);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export const api = {
  auth: {
    register: (email: string, full_name: string, password: string) =>
      request<AuthResponse>("/api/auth/register", {
        method: "POST",
        body: JSON.stringify({ email, full_name, password }),
      }),
    login: (email: string, password: string) =>
      request<AuthResponse>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      }),
    me: () => request<User>("/api/auth/me"),
  },
  dashboard: {
    overview: () => request<DashboardOverview>("/api/dashboard/overview"),
  },
  logs: {
    upload: (file: File, autoAnalyze = true) => {
      const form = new FormData();
      form.append("file", file);
      form.append("auto_analyze", String(autoAnalyze));
      return request<UploadResponse>("/api/logs/upload", {
        method: "POST",
        body: form,
      });
    },
    batches: () => request<LogBatch[]>("/api/logs/batches"),
    deleteBatch: (batchId: number) =>
      request<{ deleted: boolean }>(`/api/logs/batches/${batchId}`, { method: "DELETE" }),
    list: (params: Record<string, string | number | boolean | undefined>) => {
      const qs = new URLSearchParams();
      Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined && v !== "") qs.set(k, String(v));
      });
      return request<PaginatedLogsResponse>(`/api/logs?${qs.toString()}`);
    },
  },
  ml: {
    analyze: (body: { batch_id?: number; contamination?: number; window_minutes?: number }) =>
      request<MLAnalyzeResponse>("/api/ml/analyze", {
        method: "POST",
        body: JSON.stringify(body),
      }),
    runs: () => request<MLRun[]>("/api/ml/runs"),
    anomalies: (params: { only_anomalies?: boolean; severity?: string; run_id?: number } = {}) => {
      const qs = new URLSearchParams();
      if (params.only_anomalies !== undefined) qs.set("only_anomalies", String(params.only_anomalies));
      if (params.severity) qs.set("severity", params.severity);
      if (params.run_id !== undefined) qs.set("run_id", String(params.run_id));
      return request<Anomaly[]>(`/api/ml/anomalies?${qs.toString()}`);
    },
  },
  incidents: {
    list: (params: { status?: string; severity?: string; search?: string } = {}) => {
      const qs = new URLSearchParams();
      if (params.status) qs.set("status", params.status);
      if (params.severity) qs.set("severity", params.severity);
      if (params.search) qs.set("search", params.search);
      return request<Incident[]>(`/api/incidents?${qs.toString()}`);
    },
    detail: (id: number) => request<IncidentDetail>(`/api/incidents/${id}`),
    update: (id: number, body: { status?: string; severity?: string; title?: string }) =>
      request<Incident>(`/api/incidents/${id}`, {
        method: "PATCH",
        body: JSON.stringify(body),
      }),
    addNote: (id: number, content: string) =>
      request<IncidentNote>(`/api/incidents/${id}/notes`, {
        method: "POST",
        body: JSON.stringify({ content }),
      }),
  },
  assistant: {
    query: (question: string, incident_id?: number | null) =>
      request<AssistantMessage>("/api/assistant/query", {
        method: "POST",
        body: JSON.stringify({ question, incident_id: incident_id ?? null }),
      }),
    history: (incident_id?: number | null) => {
      const qs = incident_id ? `?incident_id=${incident_id}` : "";
      return request<AssistantMessage[]>(`/api/assistant/history${qs}`);
    },
  },
  reports: {
    downloadIncidentPdf: (id: number, uid: string) =>
      downloadBlob(`/api/reports/incidents/${id}/pdf`, `${uid}_report.pdf`),
    downloadIncidentCsv: (id: number, uid: string) =>
      downloadBlob(`/api/reports/incidents/${id}/csv`, `${uid}_evidence.csv`),
    downloadSummaryPdf: () =>
      downloadBlob("/api/reports/summary/pdf", "qyron_executive_summary.pdf"),
    downloadLogsCsv: () =>
      downloadBlob("/api/reports/logs/csv", "qyron_logs_export.csv"),
  },
  demo: {
    load: (scenario: string = "all") =>
      request<UploadResponse>("/api/demo/load", {
        method: "POST",
        body: JSON.stringify({ scenario }),
      }),
    clear: () => request<{ batches_deleted: number }>("/api/demo/clear", { method: "DELETE" }),
  },
  settings: {
    get: () => request<SettingsView>("/api/settings"),
    update: (body: { sensitivity?: number; window_minutes?: number; full_name?: string }) =>
      request<SettingsView>("/api/settings", {
        method: "PATCH",
        body: JSON.stringify(body),
      }),
  },
};
