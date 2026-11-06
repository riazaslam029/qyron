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
