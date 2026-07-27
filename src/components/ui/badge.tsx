import * as React from "react";
import { cn } from "@/lib/utils";

const variants = {
  default: "bg-brand-100 text-brand-800",
  accent: "bg-amber-100 text-amber-800",
  success: "bg-emerald-100 text-emerald-800",
  warning: "bg-orange-100 text-orange-800",
  neutral: "bg-slate-100 text-slate-700",
} as const;

export function Badge({
  className,
  variant = "default",
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & { variant?: keyof typeof variants }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium",
        variants[variant],
        className
      )}
      {...props}
    />
  );
}
