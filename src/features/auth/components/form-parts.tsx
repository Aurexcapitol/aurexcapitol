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
      {eyebrow ? <p className="text-ink-3 t-index mb-5">{eyebrow}</p> : null}
      <h1 className="text-[2.25rem] leading-[1.05] font-medium tracking-[-0.035em] text-balance md:text-[2.75rem]">
        {title}
      </h1>
      {description ? (
        <p className="text-ink-2 mt-4 max-w-[48ch] text-base leading-relaxed">{description}</p>
      ) : null}
      <div className="border-ink mt-8 border-t-2 pt-6">{children}</div>
      {footer ? (
        <div className="border-rule text-ink-2 mt-8 border-t pt-5 text-sm">{footer}</div>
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
        "border-rule text-ink border border-l-2 px-4 py-3 text-sm leading-relaxed",
        ok ? "border-l-signal-mark" : "border-l-critical",
      )}
    >
      {message}
    </div>
  );
}

/** Inline link styled for auth footers and notices. */
export const authLink = "text-ink font-medium underline decoration-1 underline-offset-4";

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
                "flex size-3.5 shrink-0 items-center justify-center border",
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
