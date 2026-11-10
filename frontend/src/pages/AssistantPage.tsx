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

          <CardContent className="flex-1 flex flex-col justify-between p-5 gap-4">
            <div className="flex-1 space-y-4 overflow-y-auto max-h-[460px] pr-1">
              {messages.length === 0 ? (
                <div className="py-16 text-center text-sm text-slate-400">
                  Select an incident or ask a question below to inspect supporting log evidence.
                </div>
              ) : (
                messages.map((m) => (
                  <div
                    key={m.id}
                    className={`rounded-xl border p-4 text-xs leading-relaxed ${
                      m.role === "user"
                        ? "ml-auto max-w-xl border-blue-500/30 bg-blue-950/25 text-slate-100"
                        : "mr-auto max-w-3xl border-slate-800 bg-[#070B14] text-slate-200"
                    }`}
                  >
                    <div className="mb-2 flex items-center justify-between gap-2 text-[11px] text-slate-400">
                      <span className="font-semibold uppercase tracking-wider">
                        {m.role === "user" ? "You" : "QYRON Assistant"}
                      </span>
                      {m.role === "assistant" && (
                        <Badge variant="violet" className="font-mono text-[10px]">
                          {m.model_used}
                        </Badge>
                      )}
                    </div>
                    <div className="whitespace-pre-wrap space-y-1">
                      {m.content.split("\n").map((line, lineIdx) => {
                        const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
                        return (
                          <div key={lineIdx} className={line.trim() === "" ? "h-2" : ""}>
                            {parts.map((part, pIdx) => {
                              if (part.startsWith("**") && part.endsWith("**")) {
                                return (
                                  <strong key={pIdx} className="font-semibold text-white">
                                    {part.slice(2, -2)}
                                  </strong>
                                );
                              }
                              if (part.startsWith("`") && part.endsWith("`")) {
                                return (
                                  <code
                                    key={pIdx}
                                    className="rounded bg-slate-800/90 px-1.5 py-0.5 font-mono text-[11px] text-blue-300"
                                  >
                                    {part.slice(1, -1)}
                                  </code>
                                );
                              }
                              return <span key={pIdx}>{part}</span>;
                            })}
                          </div>
                        );
                      })}
                    </div>
                    {m.evidence_refs && m.evidence_refs.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-1.5 border-t border-slate-800/80 pt-2.5">
                        {m.evidence_refs.map((ref, idx) => (
                          <Badge key={idx} variant="blue" className="font-mono text-[10px]">
                            {ref.label}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleSubmit} className="flex gap-2 border-t border-slate-800/80 pt-4">
              <Input
                placeholder="Ask about anomaly triggers, preceding logs, or next investigation steps..."
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                disabled={sending}
              />
              <Button type="submit" disabled={sending || !question.trim()}>
                <Send className="h-4 w-4" />
                {sending ? "Analyzing..." : "Ask"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
