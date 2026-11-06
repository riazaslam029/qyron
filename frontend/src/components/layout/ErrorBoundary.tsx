import React from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, errorMessage: "" };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, errorMessage: error.message };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-[60vh] flex-col items-center justify-center p-6 text-center">
          <div className="rounded-xl border border-rose-500/30 bg-[#0D1322] p-8 max-w-md">
            <AlertTriangle className="mx-auto mb-3 h-8 w-8 text-rose-400" />
            <h2 className="text-lg font-semibold text-white">Something went wrong</h2>
            <p className="mt-2 text-sm text-slate-400">{this.state.errorMessage}</p>
            <Button
              className="mt-5"
              onClick={() => {
                this.setState({ hasError: false, errorMessage: "" });
                window.location.reload();
              }}
            >
              <RefreshCw className="h-4 w-4" /> Reload View
            </Button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
