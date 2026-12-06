import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon?: LucideIcon;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      {Icon ? (
        <div className="border-rule bg-paper mb-3 flex size-10 items-center justify-center border">
          <Icon aria-hidden className="text-ink-2 size-5" />
        </div>
      ) : null}
      <p className="text-ink text-sm font-medium">{title}</p>
      {description ? <p className="text-ink-2 mt-1 max-w-sm text-sm">{description}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
