import { cn } from "@/lib/utils";

interface QyronLogoProps {
  size?: "sm" | "md" | "lg";
  showTagline?: boolean;
  className?: string;
}

export function QyronLogo({ size = "md", showTagline = false, className }: QyronLogoProps) {
  const dim = size === "sm" ? "h-8 w-8" : size === "lg" ? "h-10 w-10" : "h-9 w-9";
  const textSize = size === "sm" ? "text-base" : size === "lg" ? "text-xl" : "text-lg";

  return (
    <div className={cn("inline-flex items-center gap-2.5 select-none", className)}>
      <div
        className={cn(
          "relative flex shrink-0 items-center justify-center rounded-xl border border-blue-500/35 bg-[#0D1528] shadow-[0_2px_0_rgba(0,0,0,0.45),0_0_18px_-4px_rgba(59,130,246,0.45)]",
          dim
        )}
      >
        <svg viewBox="0 0 40 40" className="h-5 w-5" fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="qyronLogoGrad" x1="6" y1="6" x2="34" y2="34" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#60A5FA" />
              <stop offset="100%" stopColor="#A78BFA" />
            </linearGradient>
          </defs>
          <circle cx="18.5" cy="18.5" r="10.5" stroke="url(#qyronLogoGrad)" strokeWidth="3.5" />
          <path d="M22.5 22.5L32.5 32.5" stroke="#60A5FA" strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="18.5" cy="18.5" r="3" fill="#A78BFA" />
        </svg>
      </div>
      <div className="leading-none">
        <div className={cn("font-display font-extrabold tracking-tight text-white", textSize)}>
          QYRON
        </div>
        {showTagline && (
          <div className="mt-1 font-mono text-[10px] uppercase tracking-[0.14em] text-blue-300/80">
            Observe · Reason · Act
          </div>
        )}
      </div>
    </div>
  );
}
