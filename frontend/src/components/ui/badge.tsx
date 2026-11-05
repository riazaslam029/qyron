import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium tracking-wide",
  {
    variants: {
      variant: {
        default: "border-slate-700 bg-slate-800/80 text-slate-300",
        blue: "border-blue-500/30 bg-blue-500/10 text-blue-300",
        violet: "border-violet-500/30 bg-violet-500/10 text-violet-300",
        emerald: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
        amber: "border-amber-500/30 bg-amber-500/10 text-amber-300",
        rose: "border-rose-500/30 bg-rose-500/10 text-rose-300",
        synthetic: "border-violet-400/40 bg-violet-500/15 text-violet-200",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export function SeverityBadge({ severity }: { severity: string }) {
  const map: Record<string, VariantProps<typeof badgeVariants>["variant"]> = {
    Critical: "rose",
    CRITICAL: "rose",
    High: "rose",
    ERROR: "rose",
    Medium: "amber",
    WARN: "amber",
    Low: "blue",
    INFO: "blue",
    DEBUG: "default",
  };
  return <Badge variant={map[severity] || "default"}>{severity}</Badge>;
}

export function StatusBadge({ status }: { status: string }) {
  const map: Record<string, VariantProps<typeof badgeVariants>["variant"]> = {
    New: "rose",
    Investigating: "amber",
    Resolved: "emerald",
    "False Positive": "default",
  };
  return <Badge variant={map[status] || "default"}>{status}</Badge>;
}
