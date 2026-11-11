import React, { useEffect, useState } from "react";
import { CheckCircle2, Database, KeyRound, Save, Sliders } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { SettingsView } from "@/lib/types";
import { AppShell } from "@/components/layout/AppShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select, Skeleton } from "@/components/ui/input";

export function SettingsPage() {
  const { user, refreshUser } = useAuth();
  const [settings, setSettings] = useState<SettingsView | null>(null);
  const [sensitivity, setSensitivity] = useState(0.1);
  const [windowMinutes, setWindowMinutes] = useState(5);
  const [fullName, setFullName] = useState(user?.full_name || "");
  const [saving, setSaving] = useState(false);
  const [savedBanner, setSavedBanner] = useState(false);

  useEffect(() => {
    api.settings.get().then((s) => {
      setSettings(s);
      setSensitivity(s.sensitivity);
      setWindowMinutes(s.window_minutes);
    });
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedBanner(false);
    try {
      const updated = await api.settings.update({
        sensitivity,
        window_minutes: windowMinutes,
        full_name: fullName,
      });
      setSettings(updated);
      await refreshUser();
      setSavedBanner(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell
      title="Platform Settings"
      subtitle="Configure default ML sensitivity, aggregation windows, and inspect backend capabilities"
    >
      {!settings ? (
        <Skeleton className="h-72" />
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Sliders className="h-4 w-4 text-blue-400" />
                ML & Profile Preferences
              </CardTitle>
              <CardDescription>
                Defaults applied automatically when uploading new log batches
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSave} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-300">Display Name</label>
                  <Input
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    minLength={2}
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-slate-300">
                      Default Contamination Sensitivity
                    </span>
                    <span className="font-mono text-blue-300 tabular-nums">
                      {(sensitivity * 100).toFixed(0)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.03}
                    max={0.35}
                    step={0.01}
                    value={sensitivity}
                    onChange={(e) => setSensitivity(Number(e.target.value))}
                    className="w-full accent-blue-500"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-300">
                    Default Aggregation Window
                  </label>
                  <Select
                    value={windowMinutes}
                    onChange={(e) => setWindowMinutes(Number(e.target.value))}
                    className="w-full"
                  >
                    <option value={1}>1 minute</option>
                    <option value={5}>5 minutes</option>
                    <option value={10}>10 minutes</option>
                    <option value={15}>15 minutes</option>
                  </Select>
                </div>

                {savedBanner && (
                  <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-xs text-emerald-300">
                    <CheckCircle2 className="h-4 w-4" /> Settings saved.
                  </div>
                )}

                <Button type="submit" disabled={saving}>
                  <Save className="h-4 w-4" /> {saving ? "Saving..." : "Save Configuration"}
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Database className="h-4 w-4 text-violet-400" />
                System & Security Status
              </CardTitle>
              <CardDescription>
                Server-managed configuration (API keys are never exposed to the client)
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#070B14] p-3">
                <div className="flex items-center gap-2">
                  <KeyRound className="h-4 w-4 text-blue-400" />
                  <span>Gemini AI Assistant Integration</span>
                </div>
                {settings.gemini_configured ? (
                  <Badge variant="emerald">Configured ({settings.gemini_model})</Badge>
                ) : (
                  <Badge variant="amber">Offline Evidence Engine Active</Badge>
                )}
              </div>

              <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#070B14] p-3">
                <span>Database Engine</span>
                <Badge variant="blue" className="font-mono uppercase">
                  {settings.database_dialect}
                </Badge>
              </div>

              <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#070B14] p-3">
                <span>Max Upload Size Limit</span>
                <span className="font-mono text-slate-200">{settings.max_upload_size_mb} MB</span>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </AppShell>
  );
}
