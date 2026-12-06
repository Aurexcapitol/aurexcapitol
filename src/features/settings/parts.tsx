"use client";

import { Paperclip, X } from "lucide-react";
import { useId, useRef, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export type Tone = "ok" | "wait" | "bad" | "plain";

const TONE: Record<Tone, string> = {
  ok: "border-l-[var(--l-signal-mark)]",
  wait: "border-l-[var(--l-caution)]",
  bad: "border-l-[var(--l-critical)]",
  plain: "border-l-[var(--l-rule-strong)]",
};

/** Ruled status note with a coloured left edge, as on Overview. */
export function Notice({
  tone,
  title,
  children,
  className,
}: {
  tone: Tone;
  title: string;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div
      role="status"
      className={cn("border-rule border border-l-2 px-4 py-3", TONE[tone], className)}
    >
      <p className="text-ink text-sm font-medium">{title}</p>
      {children ? <div className="text-ink-2 mt-1 text-sm leading-relaxed">{children}</div> : null}
    </div>
  );
}

const MARK: Record<Tone, string> = {
  ok: "bg-signal-mark",
  wait: "bg-caution",
  bad: "bg-critical",
  plain: "bg-rule-strong",
};

export function StatusMark({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span className="text-ink inline-flex items-center gap-2 text-sm whitespace-nowrap">
      <span aria-hidden className={cn("size-2 shrink-0", MARK[tone])} />
      {children}
    </span>
  );
}

export function SectionHead({
  index,
  id,
  title,
  aside,
}: {
  index: string;
  id: string;
  title: string;
  aside?: ReactNode;
}) {
  return (
    <div className="border-ink flex items-baseline justify-between gap-4 border-t-2 pt-4">
      <div className="flex items-baseline gap-4">
        <span className="text-ink-3 t-index">{index}</span>
        <h2 id={id} className="text-base font-medium">
          {title}
        </h2>
      </div>
      {aside}
    </div>
  );
}

/** File picker styled like the deposit proof picker. */
export function FilePick({
  label,
  hint,
  accept,
  file,
  onChange,
  error,
}: {
  label: string;
  hint: string;
  accept: string;
  file: File | null;
  onChange: (file: File | null) => void;
  error?: string;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-ink text-sm font-medium">
        {label}
      </label>
      <input
        ref={input}
        id={id}
        type="file"
        accept={accept}
        className="sr-only"
        aria-invalid={!!error}
        aria-describedby={`${id}-note`}
        onChange={(e) => onChange(e.target.files?.[0] ?? null)}
      />
      {file ? (
        <div className="border-rule-strong flex min-h-11 items-center justify-between gap-3 border px-3 text-sm">
          <span className="text-ink flex min-w-0 items-center gap-2">
            <Paperclip aria-hidden className="text-ink-3 size-4 shrink-0" />
            <span className="truncate">{file.name}</span>
          </span>
          <button
            type="button"
            onClick={() => {
              onChange(null);
              if (input.current) input.current.value = "";
            }}
            className="text-ink-2 hover:text-ink -mr-2 flex size-9 items-center justify-center"
            aria-label={`Remove ${label.toLowerCase()}`}
          >
            <X aria-hidden className="size-4" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => input.current?.click()}
          className={cn(
            "text-ink-2 hover:text-ink hover:border-ink flex min-h-11 items-center gap-2 border border-dashed px-3 text-left text-sm transition-colors duration-150",
            error ? "border-critical" : "border-rule-strong",
          )}
        >
          <Paperclip aria-hidden className="size-4 shrink-0" />
          Choose file
        </button>
      )}
      <p
        id={`${id}-note`}
        role={error ? "alert" : undefined}
        className={cn("text-xs", error ? "text-critical" : "text-ink-2")}
      >
        {error ?? hint}
      </p>
    </div>
  );
}
