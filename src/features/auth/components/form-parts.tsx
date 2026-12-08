"use client";

import { Check, Loader2 } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Page frame for one auth step: eyebrow, large title, ruled form area. */
export function AuthCard({
  eyebrow,
  title,
  description,
  children,
  footer,
}: {
  eyebrow?: string;
  title: string;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div>
      {eyebrow ? <p className="a-chip mb-5">{eyebrow}</p> : null}
      <h1 className="a-display text-[2rem] leading-[1.08] font-bold tracking-[-0.03em] text-balance md:text-[2.375rem]">
        {title}
      </h1>
      {description ? (
        <p className="text-ink-2 mt-3 max-w-[48ch] text-base leading-relaxed">{description}</p>
      ) : null}
      <div className="mt-7">{children}</div>
      {footer ? (
        <div className="text-ink-2 mt-7 border-t border-(--a-hairline) pt-5 text-sm">{footer}</div>
      ) : null}
    </div>
  );
}

export function SubmitButton({
  children,
  pendingLabel,
  variant,
}: {
  children: ReactNode;
  pendingLabel?: string;
  variant?: ComponentProps<typeof Button>["variant"];
}) {
  const { pending } = useFormStatus();
  return (
    <Button
      type="submit"
      size="lg"
      variant={variant}
      className="w-full"
      disabled={pending}
      aria-busy={pending}
    >
      {pending ? (
        <>
          <Loader2 aria-hidden className="size-4 animate-spin" />
          {pendingLabel ?? "Please wait…"}
        </>
      ) : (
        children
      )}
    </Button>
  );
}

/** Result line: a 2px left rule carries the tone, the words carry the meaning. */
export function FormMessage({ message, ok }: { message?: ReactNode; ok?: boolean }) {
  if (!message) return null;
  return (
    <div
      role={ok ? "status" : "alert"}
      className={cn(
        "text-ink rounded-2xl border px-4 py-3 text-sm leading-relaxed",
        ok
          ? "border-[color-mix(in_srgb,var(--l-signal-mark)_35%,transparent)] bg-[color-mix(in_srgb,var(--l-signal-mark)_8%,transparent)]"
          : "border-[color-mix(in_srgb,var(--l-critical)_35%,transparent)] bg-[color-mix(in_srgb,var(--l-critical)_8%,transparent)]",
      )}
    >
      {message}
    </div>
  );
}

/** Inline link styled for auth footers and notices. */
export const authLink = "a-link font-semibold";

const RULES: [string, (v: string) => boolean][] = [
  ["10+ characters", (v) => v.length >= 10],
  ["Uppercase letter", (v) => /[A-Z]/.test(v)],
  ["Lowercase letter", (v) => /[a-z]/.test(v)],
  ["Number", (v) => /[0-9]/.test(v)],
];

/** Live password requirements; mirrors passwordSchema. Not announced on every key. */
export function PasswordChecklist({ value, id }: { value: string; id: string }) {
  return (
    <ul id={id} className="mt-1 grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
      {RULES.map(([label, test]) => {
        const met = test(value);
        return (
          <li
            key={label}
            className={cn("flex items-center gap-2", met ? "text-ink" : "text-ink-3")}
          >
            <span
              aria-hidden
              className={cn(
                "flex size-3.5 shrink-0 items-center justify-center rounded-full border",
                met ? "border-signal-mark bg-signal-mark text-paper" : "border-rule-strong",
              )}
            >
              {met ? <Check className="size-2.5" strokeWidth={3} /> : null}
            </span>
            {label}
            <span className="sr-only">{met ? "(met)" : "(not yet)"}</span>
          </li>
        );
      })}
    </ul>
  );
}
