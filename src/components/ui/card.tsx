import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Card({ className, ...props }: ComponentProps<"section">) {
  return <section className={cn("border-rule bg-paper border", className)} {...props} />;
}

export function CardHeader({
  title,
  description,
  action,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <header
      className={cn(
        "border-rule flex flex-wrap items-start justify-between gap-3 border-b px-4 py-3 md:px-5",
        className,
      )}
    >
      <div className="min-w-0">
        <h2 className="text-ink text-sm font-semibold">{title}</h2>
        {description ? <p className="text-ink-2 mt-0.5 text-sm">{description}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </header>
  );
}

export function CardBody({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("p-4 md:p-5", className)} {...props} />;
}
