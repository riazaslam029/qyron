export interface User {
  id: number;
  email: string;
  full_name: string;
  role: string;
  sensitivity: number;
  window_minutes: number;
  created_at: string;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface LogBatch {
  id: number;
  filename: string;
  file_format: string;
  file_size_bytes: number;
  total_lines: number;
  parsed_count: number;
  error_lines_count: number;
  duplicate_count: number;
  validation_warnings: string[];
  is_synthetic: boolean;
  scenario_name: string | null;
  created_at: string;
}

export interface LogEntry {
  id: number;
  batch_id: number;
  timestamp: string;
  level: string;
  service: string;
  error_category: string;
  message: string;
  message_template: string;
  is_duplicate: boolean;
  latency_ms: number | null;
  status_code: number | null;
  ip_address: string | null;
  raw_line: string;
  ground_truth_anomaly: boolean | null;
  is_synthetic: boolean;
}

export interface PaginatedLogsResponse {
  items: LogEntry[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
  services: string[];
  categories: string[];
}

export interface UploadResponse {
  batch: LogBatch;
  auto_analysis_triggered: boolean;
  ml_run_id: number | null;
  anomalies_detected: number;
  incidents_created: number;
}

export interface FeatureContribution {
  feature: string;
  label: string;
  current_value: number;
  baseline_mean: number;
  baseline_median: number;
  z_score: number;
  pct_change: number;
  direction: "elevated" | "depressed" | "normal";
}

export interface Anomaly {
  id: number;
  ml_run_id: number;
  batch_id: number | null;
  window_start: string;
  window_end: string;
  anomaly_score: number;
  raw_iforest_score: number;
  is_anomaly: boolean;
  severity: "Low" | "Medium" | "High" | "Critical";
  feature_vector: Record<string, number>;
  feature_contributions: FeatureContribution[];
  explanation_summary: string;
  confidence_limitations: string;
  related_log_ids: number[];
  is_synthetic: boolean;
  created_at: string;
  sample_logs: LogEntry[];
}

export interface EvaluationMetrics {
  labeled_windows: number;
  precision: number;
  recall: number;
  f1_score: number;
  roc_auc: number | null;
  confusion_matrix: { tp: number; fp: number; tn: number; fn: number };
  note: string;
}

export interface MLRun {
  id: number;
  batch_id: number | null;
  algorithm: string;
  contamination: number;
  window_minutes: number;
  total_windows: number;
  anomalous_windows: number;
  feature_names: string[];
  baseline_stats: Record<string, { mean: number; std: number; median: number; p95: number; max: number }>;
  evaluation_metrics: EvaluationMetrics | null;
  model_notes: string;
  is_synthetic: boolean;
  created_at: string;
}

export interface MLAnalyzeResponse {
  run: MLRun;
  anomalies_detected: number;
  incidents_created: number;
}

export interface RootCauseHypothesis {
  hypothesis: string;
  confidence: string;
  supporting_evidence: string[];
  limitations: string;
}

export interface TimelineEvent {
  timestamp: string;
  event: string;
  log_id: number;
  level: string;
}

export interface IncidentNote {
  id: number;
  incident_id: number;
  author_name: string;
  content: string;
  created_at: string;
}

export interface Incident {
  id: number;
  incident_uid: string;
  title: string;
  status: "New" | "Investigating" | "Resolved" | "False Positive";
  severity: "Low" | "Medium" | "High" | "Critical";
  cluster_id: number | null;
  primary_service: string;
  error_category: string;
  started_at: string;
  ended_at: string;
  log_count: number;
  anomaly_score: number;
  summary: string;
  root_cause_hypotheses: RootCauseHypothesis[];
  timeline_events: TimelineEvent[];
  related_log_ids: number[];
  related_anomaly_ids: number[];
  is_synthetic: boolean;
  created_at: string;
  updated_at: string;
}

export interface IncidentDetail extends Incident {
  notes: IncidentNote[];
  related_logs: LogEntry[];
  related_anomalies: Anomaly[];
}

export interface TimeSeriesPoint {
  bucket: string;
  total: number;
  errors: number;
  warnings: number;
  anomalies: number;
}

export interface DistributionItem {
  name: string;
  count: number;
}

export interface DashboardOverview {
  total_logs: number;
  error_count: number;
  warning_count: number;
  detected_anomalies: number;
  active_incidents: number;
  health_score: number;
  health_status: "Healthy" | "Degraded" | "Critical" | "No Data";
  synthetic_logs_count: number;
  real_logs_count: number;
  activity_over_time: TimeSeriesPoint[];
  error_distribution: DistributionItem[];
  severity_distribution: DistributionItem[];
  recent_incidents: Incident[];
}

export interface EvidenceRef {
  type: string;
  id: number;
  label: string;
}

export interface AssistantMessage {
  id: number;
  incident_id: number | null;
  role: "user" | "assistant";
  content: string;
  evidence_refs: EvidenceRef[];
  model_used: string;
  created_at: string;
}

export interface SettingsView {
  sensitivity: number;
  window_minutes: number;
  gemini_configured: boolean;
  gemini_model: string;
  max_upload_size_mb: number;
  database_dialect: string;
}
