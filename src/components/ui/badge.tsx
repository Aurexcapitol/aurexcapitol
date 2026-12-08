import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type Tone = "neutral" | "success" | "warning" | "danger" | "info";

const tones: Record<Tone, string> = {
  neutral: "border-rule-strong bg-paper text-ink-2",
  success: "border-signal-mark bg-signal-wash text-signal",
  warning: "border-caution bg-caution-wash text-caution",
  danger: "border-critical bg-critical-wash text-critical",
  info: "border-rule-strong bg-paper text-ink-2",
};

export function Badge({
  tone = "neutral",
  children,
  className,
}: {
  tone?: Tone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

/** Maps every status value used in the schema to a colour (emerald = good, amber = waiting). */
const statusTones: Record<string, Tone> = {
  ACTIVE: "success",
  APPROVED: "success",
  PAID: "success",
  SUCCESS: "success",
  CONFIRMED: "success",
  RESOLVED: "success",
  PUBLIC: "success",
  PENDING: "warning",
  EXIT_PENDING: "warning",
  SKIPPED_PAUSED: "warning",
  NOT_SUBMITTED: "neutral",
  OPEN: "info",
  IN_PROGRESS: "info",
  RUNNING: "info",
  SOLD_OUT: "warning",
  HIDDEN_INVITE: "neutral",
  REJECTED: "danger",
  FAILED: "danger",
  CANCELLED: "neutral",
  CLOSED: "neutral",
};

export function StatusPill({ status, label }: { status: string; label?: string }) {
  const tone = statusTones[status] ?? "neutral";
  const text = label ?? status.replace(/_/g, " ").toLowerCase();
  return (
    <Badge tone={tone} className="capitalize">
      <span
        aria-hidden
        className={cn("size-1.5 rounded-full", {
          "bg-signal-mark": tone === "success",
          "bg-caution": tone === "warning",
          "bg-critical": tone === "danger",
          "bg-info": tone === "info",
          "bg-subtle": tone === "neutral",
        })}
      />
      {text}
    </Badge>
  );
}
