import React, { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Bot, Send, ShieldAlert, Sparkles } from "lucide-react";
import { api } from "@/lib/api";
import type { AssistantMessage, Incident } from "@/lib/types";
import { AppShell } from "@/components/layout/AppShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";

const QUICK_PROMPTS = [
  "Why was this incident detected?",
  "What happened before this error?",
  "Which errors are related?",
  "What should I investigate next?",
  "Summarize this incident.",
];

export function AssistantPage() {
  const [searchParams] = useSearchParams();
  const initialInc = searchParams.get("incidentId");

  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [selectedIncidentId, setSelectedIncidentId] = useState<string>(initialInc || "");
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [question, setQuestion] = useState("");
  const [sending, setSending] = useState(false);

  const loadContext = async (incIdStr = selectedIncidentId) => {
    const incId = incIdStr ? Number(incIdStr) : undefined;
    const [incList, hist] = await Promise.all([
      api.incidents.list(),
      api.assistant.history(incId ?? null),
    ]);
    setIncidents(incList);
    setMessages(hist);
  };

  useEffect(() => {
    loadContext(selectedIncidentId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedIncidentId]);

  const askQuestion = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    setSending(true);
    try {
      const incId = selectedIncidentId ? Number(selectedIncidentId) : null;
      await api.assistant.query(trimmed, incId);
      setQuestion("");
      const updated = await api.assistant.history(incId);
      setMessages(updated);
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    askQuestion(question);
  };

  return (
    <AppShell
      title="AI Investigation Assistant"
      subtitle="Evidence-grounded incident Q&A backed by actual logs and ML metrics (works with or without Gemini API)"
      onDemoChanged={() => loadContext(selectedIncidentId)}
    >
      <div className="grid gap-6 lg:grid-cols-4">
        {/* Left Context Panel */}
        <Card className="lg:col-span-1 h-fit">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-violet-400" />
              Investigation Scope
            </CardTitle>
            <CardDescription>Bind conversation to a specific incident</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Select
              value={selectedIncidentId}
              onChange={(e) => setSelectedIncidentId(e.target.value)}
              className="w-full"
            >
              <option value="">Workspace-wide Logs</option>
              {incidents.map((inc) => (
                <option key={inc.id} value={inc.id}>
                  {inc.incident_uid} • {inc.primary_service} ({inc.severity})
                </option>
              ))}
            </Select>

            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Suggested Questions
              </div>
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={sending}
                  onClick={() => askQuestion(q)}
                  className="w-full rounded-lg border border-slate-800 bg-[#070B14] px-3 py-2 text-left text-xs text-slate-300 transition-colors hover:border-blue-500/40 hover:text-white cursor-pointer"
                >
                  {q}
                </button>
              ))}
            </div>

            <div className="rounded-lg border border-amber-500/20 bg-amber-500/5 p-3 text-[11px] text-amber-200/90 flex gap-2">
              <ShieldAlert className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" />
              <span>
                Answers are strictly constrained to stored log & ML evidence. Missing data is
                reported explicitly.
              </span>
            </div>
          </CardContent>
        </Card>

        {/* Chat Panel */}
        <Card className="lg:col-span-3 flex flex-col min-h-[540px]">
          <CardHeader className="border-b border-slate-800/80">
            <CardTitle className="flex items-center gap-2">
              <Bot className="h-4 w-4 text-blue-400" />
              Evidence-Grounded Investigation Thread
            </CardTitle>
          </CardHeader>

