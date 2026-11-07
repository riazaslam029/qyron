import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Activity,
  AlertOctagon,
  ArrowRight,
  Bot,
  CheckCircle2,
  Cpu,
  FileSpreadsheet,
  Radar,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { QyronLogo } from "@/components/QyronLogo";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/lib/auth";

const WORKFLOW_STEPS = [
  {
    step: "01",
    phase: "Observe",
    title: "Ingest & Normalize",
    desc: "Upload CSV, JSON, TXT, or server logs. Automatic timestamp extraction, deduplication, and error categorization.",
    icon: FileSpreadsheet,
  },
  {
    step: "02",
    phase: "Reason",
    title: "Isolation Forest ML",
    desc: "Engineers 10 time-window telemetry features and detects statistical anomalies without rigid brittle thresholds.",
    icon: Radar,
  },
  {
    step: "03",
    phase: "Reason",
    title: "DBSCAN Incident Grouping",
    desc: "TF-IDF vectorization + temporal DBSCAN clusters noisy error storms into deduplicated, actionable incidents.",
    icon: AlertOctagon,
  },
  {
    step: "04",
    phase: "Act",
    title: "Explainable AI & Reports",
    desc: "Inspect exact feature z-scores, baseline shifts, evidence-grounded AI summaries, and export PDF/CSV reports.",
    icon: Bot,
  },
];

const METRIC_HIGHLIGHTS = [
  { value: "10", label: "Engineered Window Features", note: "Volume, rates, latency & entropy" },
  { value: "200", label: "Isolation Forest Trees", note: "StandardScaler normalized windows" },
  { value: "100%", label: "Evidence Grounded", note: "Every insight cites exact log IDs" },
  { value: "0", label: "External API Keys Required", note: "Deterministic engine works offline" },
];

const MARQUEE_ITEMS = [
  "OBSERVE · REASON · ACT",
  "ISOLATION FOREST ANOMALY SCORING",
  "TF-IDF + DBSCAN CLUSTERING",
  "EXPLAINABLE Z-SCORE ATTRIBUTION",
  "EVIDENCE-GROUNDED INVESTIGATION",
  "PDF & CSV AUDIT REPORTS",
];

export function LandingPage() {
  const { user } = useAuth();
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <div className="min-h-screen bg-[#060A14] text-slate-100 grid-telemetry">
      {/* Sticky Glass Navbar */}
      <header
        className={`sticky top-0 z-40 transition-all ${
          scrolled
            ? "border-b border-[#1E2B4A] bg-[#060A14]/90 backdrop-blur-md shadow-lg"
            : "border-b border-transparent bg-transparent"
        }`}
      >
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link to="/">
            <QyronLogo size="md" showTagline />
          </Link>
          <div className="flex items-center gap-3">
            {user ? (
              <Button asChild size="sm">
                <Link to="/dashboard">
                  Open Console <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            ) : (
              <>
                <Button asChild variant="ghost" size="sm">
                  <Link to="/auth">Sign In</Link>
                </Button>
                <Button asChild size="sm">
                  <Link to="/auth?mode=register">
                    Launch QYRON <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Split Hero Section */}
      <section className="relative overflow-hidden border-b border-[#1E2B4A]">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
          <div className="grid items-center gap-12 lg:grid-cols-12">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35 }}
              className="lg:col-span-7"
            >
              <Badge variant="blue" className="mb-4 font-mono">
                <Cpu className="h-3 w-3" /> QYRON · AUTONOMOUS SYSTEM INTELLIGENCE
              </Badge>
              <h1 className="font-display text-4xl font-extrabold tracking-tight text-white sm:text-5xl lg:text-[3.4rem] lg:leading-[1.08]">
                Observe. <span className="qyron-swipe">Reason.</span> Act.
              </h1>
              <p className="mt-5 max-w-2xl text-base leading-relaxed text-slate-300 sm:text-lg">
                QYRON is an autonomous system intelligence platform that ingests production logs,
                isolates anomalous behavior with explainable machine learning, clusters recurring
                failures, and guides evidence-based incident response.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Button asChild size="lg">
                  <Link to={user ? "/dashboard" : "/auth?mode=register"}>
                    Explore Live Platform <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
                <Button asChild variant="secondary" size="lg">
                  <Link to={user ? "/anomalies" : "/auth"}>Sign In to Workspace</Link>
                </Button>
              </div>
              <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-400">
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" /> Functional without an API key
                </span>
                <span className="flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-blue-400" /> Isolated multi-tenant workspaces
                </span>
                <span className="flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-violet-400" /> Synthetic incident sandbox included
                </span>
              </div>
            </motion.div>

            {/* Right Living Telemetry Card */}
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.08 }}
              className="lg:col-span-5"
            >
              <div className="rounded-2xl border-2 border-[#2D406B] bg-[#0B1120] p-5 shadow-[6px_6px_0_rgba(37,99,235,0.28)]">
                <div className="flex items-center justify-between border-b border-[#1E2B4A] pb-3">
                  <span className="flex items-center gap-2 font-mono text-xs text-blue-300">
                    <Activity className="h-3.5 w-3.5" />
                    qyron.engine :: xai_window_report
                  </span>
                  <Badge variant="rose">Risk 0.91 • High</Badge>
                </div>
                <div className="mt-4 space-y-3 font-mono text-xs">
                  <div className="rounded-lg border border-[#1E2B4A] bg-[#060A14] p-3">
                    <div className="text-slate-400">INC-2026-8F4A1C · order-service</div>
                    <div className="mt-1 text-rose-300">
                      PostgreSQL connection pool exhausted (18 clustered events)
                    </div>
                  </div>
                  <div className="space-y-2 text-[11px]">
                    <div className="flex items-center justify-between text-slate-300">
                      <span>error_rate</span>
                      <span className="tabular-nums text-rose-400">78.3% vs 2.1% (+4.4σ)</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-800">
                      <div className="h-1.5 w-[88%] rounded-full bg-blue-500" />
                    </div>
                    <div className="flex items-center justify-between text-slate-300">
                      <span>p95_latency_ms</span>
                      <span className="tabular-nums text-violet-300">5012ms vs 64ms (+3.9σ)</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-800">
                      <div className="h-1.5 w-[76%] rounded-full bg-violet-500" />
                    </div>
                  </div>
                  <p className="border-t border-[#1E2B4A] pt-3 text-[11px] leading-relaxed text-slate-400 font-sans">
                    Confidence note: Statistical deviation detected across 19 observed windows.
                    Correlate with DB lock telemetry before confirming root cause.
                  </p>
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Marquee Band (ExamGuard-inspired clean architectural strip) */}
      <div className="overflow-hidden border-b border-[#1E2B4A] bg-[#0B1120] py-3">
        <div className="animate-marquee items-center gap-8 font-mono text-xs tracking-widest text-blue-300/90">
          {[...MARQUEE_ITEMS, ...MARQUEE_ITEMS].map((item, idx) => (
            <span key={idx} className="inline-flex items-center gap-8 whitespace-nowrap">
              <span>{item}</span>
              <span className="text-violet-400">✦</span>
            </span>
          ))}
        </div>
      </div>

      {/* Stats Strip */}
      <section className="mx-auto max-w-7xl px-4 pt-14 sm:px-6 lg:px-8">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {METRIC_HIGHLIGHTS.map((m) => (
            <div
              key={m.label}
              className="card-lift rounded-xl border border-[#1E2B4A] bg-[#0B1120] p-5"
            >
              <div className="font-mono text-3xl font-bold tabular-nums text-blue-400">
                {m.value}
              </div>
              <div className="mt-1.5 text-sm font-semibold text-white">{m.label}</div>
              <div className="mt-0.5 text-xs text-slate-400">{m.note}</div>
            </div>
          ))}
        </div>
      </section>

      {/* 4-Step Autonomous Intelligence Pipeline */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <div className="font-mono text-xs uppercase tracking-widest text-violet-300">
            Architecture
          </div>
          <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-white">
            Autonomous Intelligence Pipeline
          </h2>
          <p className="mt-2 text-sm text-slate-400">
            Every stage from raw ingestion to root-cause triage is deterministic, inspectable, and grounded in actual telemetry.
          </p>
        </div>

        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {WORKFLOW_STEPS.map((w) => {
            const Icon = w.icon;
            return (
              <div
                key={w.step}
                className="group card-lift rounded-xl border border-[#1E2B4A] bg-[#0B1120] p-5 hover:border-blue-500/40"
              >
                <div className="flex items-center justify-between">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-500/10 border border-blue-500/25 text-blue-400 transition-transform group-hover:-rotate-6">
                    <Icon className="h-4 w-4" />
                  </div>
                  <Badge variant="violet" className="font-mono text-[10px]">
                    {w.step} · {w.phase}
                  </Badge>
                </div>
                <h3 className="mt-4 text-sm font-semibold text-white">{w.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-400">{w.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-[#1E2B4A] bg-[#080D1A] py-8 text-center text-xs text-slate-500">
        QYRON — Autonomous System Intelligence · Observe. Reason. Act.
      </footer>
    </div>
  );
}
