import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type KpiTone = "default" | "success" | "warning";

export function KpiCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "default",
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: LucideIcon;
  tone?: KpiTone;
}) {
  return (
    <div className="border-rule bg-paper border p-4 md:p-5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-ink-2 text-xs font-medium tracking-wide uppercase">{label}</p>
        {Icon ? (
          <Icon
            aria-hidden
            className={cn("size-4", {
              "text-ink-3": tone === "default",
              "text-signal": tone === "success",
              "text-caution": tone === "warning",
            })}
          />
        ) : null}
      </div>
      <p
        className={cn("num mt-2 text-2xl font-semibold tracking-tight", {
          "text-ink": tone === "default",
          "text-signal": tone === "success",
          "text-caution": tone === "warning",
        })}
      >
        {value}
      </p>
      {hint ? <p className="text-ink-2 mt-1 text-xs">{hint}</p> : null}
    </div>
  );
}

export function KpiGrid({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">{children}</div>;
}
