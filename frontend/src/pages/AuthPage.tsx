import React, { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowRight, CheckCircle2, Loader2, Radar, ShieldCheck } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { ApiError } from "@/lib/api";
import { QyronLogo } from "@/components/QyronLogo";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

export function AuthPage() {
  const [searchParams] = useSearchParams();
  const initialMode = searchParams.get("mode") === "register" ? "register" : "login";
  const [mode, setMode] = useState<"login" | "register">(initialMode);
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const { login, register } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === "register") {
        await register(email, fullName, password);
      } else {
        await login(email, password);
      }
      navigate("/dashboard");
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError("Unable to reach authentication server.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#060A14] grid-telemetry flex items-center justify-center px-4 py-12">
      <div className="mx-auto grid w-full max-w-5xl items-center gap-10 lg:grid-cols-[minmax(0,1fr)_440px]">
        {/* Left Identity Column (ExamGuard/SehatStock split layout) */}
        <div className="hidden lg:block space-y-6 pr-6">
          <Link to="/">
            <QyronLogo size="lg" showTagline />
          </Link>
          <h1 className="font-display text-3xl font-extrabold tracking-tight text-white leading-tight">
            Autonomous System Intelligence for <span className="qyron-swipe">Production Teams.</span>
          </h1>
          <p className="text-sm leading-relaxed text-slate-400">
            Access isolated telemetry ingestion, Isolation Forest anomaly detection, TF-IDF +
            DBSCAN incident grouping, and evidence-grounded investigation tools.
          </p>
          <div className="space-y-3 pt-2 text-xs text-slate-300">
            <div className="flex items-center gap-2.5">
              <Radar className="h-4 w-4 text-blue-400" />
              <span>Unsupervised Isolation Forest scoring with z-score XAI explanations</span>
            </div>
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="h-4 w-4 text-violet-400" />
              <span>Strict per-user data isolation and safe non-executing log parsing</span>
            </div>
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              <span>Built-in synthetic demo sandbox ready in one click</span>
            </div>
          </div>
        </div>

        {/* Right Auth Card */}
        <div>
          <div className="mb-6 flex justify-center lg:hidden">
            <Link to="/">
              <QyronLogo size="md" showTagline />
            </Link>
          </div>

          <Card className="border-[#2D406B] bg-[#0B1120] shadow-[6px_6px_0_rgba(37,99,235,0.22)]">
            <CardHeader>
              <div className="flex rounded-lg border border-[#1E2B4A] bg-[#060A14] p-1 mb-3">
                <button
                  type="button"
                  onClick={() => {
                    setMode("login");
                    setError(null);
                  }}
                  className={`flex-1 rounded-md py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    mode === "login"
                      ? "bg-blue-600 text-white"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode("register");
                    setError(null);
                  }}
                  className={`flex-1 rounded-md py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    mode === "register"
                      ? "bg-blue-600 text-white"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  Create Account
                </button>
              </div>
              <CardTitle className="text-lg">
                {mode === "login" ? "Sign in to QYRON" : "Create your QYRON workspace"}
              </CardTitle>
              <CardDescription>
                {mode === "login"
                  ? "Access isolated logs, ML anomaly runs, and incident timelines."
                  : "Every workspace includes isolated storage, ML pipelines, and demo scenarios."}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-4">
                {mode === "register" && (
                  <div className="space-y-1.5">
                    <label htmlFor="fullName" className="text-xs font-medium text-slate-300">
                      Full Name
                    </label>
                    <Input
                      id="fullName"
                      required
                      minLength={2}
                      placeholder="Alex Rivera"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                    />
                  </div>
                )}

                <div className="space-y-1.5">
                  <label htmlFor="email" className="text-xs font-medium text-slate-300">
                    Work Email
                  </label>
                  <Input
                    id="email"
                    type="email"
                    required
                    placeholder="engineer@qyron.ai"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="password" className="text-xs font-medium text-slate-300">
                    Password
                  </label>
                  <Input
                    id="password"
                    type="password"
                    required
                    minLength={8}
                    placeholder="At least 8 characters"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </div>

                {error && (
                  <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                    {error}
                  </div>
                )}

                <Button type="submit" className="w-full" disabled={submitting}>
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" /> Authenticating...
                    </>
                  ) : (
                    <>
                      {mode === "login" ? "Sign In" : "Create Workspace"}{" "}
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
