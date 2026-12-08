import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

const control =
  "w-full min-h-11 rounded-xl border border-[color:var(--a-tint-border,var(--l-rule-strong))] bg-[color:var(--a-glass-strong,var(--l-paper))] px-3.5 text-sm text-ink placeholder:text-ink-3 transition-[border-color,box-shadow] focus:border-[#7c3aed] focus:shadow-[0_0_0_3px_rgb(124_58_237/0.18)] focus:outline-none aria-[invalid=true]:border-critical disabled:opacity-50";

export function Label({ className, ...props }: ComponentProps<"label">) {
  return <label className={cn("text-ink text-sm font-medium", className)} {...props} />;
}

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn(control, className)} {...props} />;
}

export function Select({ className, ...props }: ComponentProps<"select">) {
  return <select className={cn(control, "pr-8", className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea className={cn(control, "min-h-28 py-2.5", className)} {...props} />;
}

/** Label + control + hint/error, wired for screen readers. */
export function Field({
  id,
  label,
  hint,
  error,
  children,
  className,
}: {
  id: string;
  label: ReactNode;
  hint?: ReactNode;
  error?: string | string[];
  children: ReactNode;
  className?: string;
}) {
  const message = Array.isArray(error) ? error[0] : error;
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <Label htmlFor={id}>{label}</Label>
      {children}
      {message ? (
        <p id={`${id}-error`} role="alert" className="text-critical text-xs">
          {message}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-ink-2 text-xs">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
