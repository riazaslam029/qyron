import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/70 focus-visible:ring-offset-2 focus-visible:ring-offset-[#060A14] disabled:pointer-events-none disabled:opacity-50 active:scale-[0.98] cursor-pointer",
  {
    variants: {
      variant: {
        default:
          "bg-blue-600 text-white hover:bg-blue-500 hover:-translate-y-px shadow-[0_2px_0_rgb(15_23_42/0.8),0_8px_18px_-6px_rgba(37,99,235,0.5)]",
        secondary:
          "bg-[#111A30] text-slate-200 border border-[#243456] hover:bg-[#17233F] hover:text-white hover:-translate-y-px shadow-[0_2px_0_rgb(0_0_0/0.35)]",
        outline:
          "border border-[#243456] bg-transparent text-slate-300 hover:bg-[#111A30] hover:text-white",
        ghost: "text-slate-300 hover:bg-[#111A30] hover:text-white",
        destructive:
          "bg-rose-600/90 text-white hover:bg-rose-500 shadow-[0_2px_0_rgb(0_0_0/0.35)]",
        violet:
          "bg-violet-600/90 text-white hover:bg-violet-500 hover:-translate-y-px shadow-[0_2px_0_rgb(15_23_42/0.8),0_8px_18px_-6px_rgba(139,92,246,0.45)]",
      },
      size: {
        default: "h-10 px-4 py-2",
        sm: "h-8 rounded-md px-3 text-xs",
        lg: "h-11 rounded-lg px-6 text-base",
        icon: "h-9 w-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";
