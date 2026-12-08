"use client";

import Link from "next/link";
import { useEffect } from "react";

/** Sends a caught client error to /api/client-errors (structured server log). */
export function reportClientError(error: unknown, boundary: string) {
  try {
    const e = error as { message?: unknown; digest?: unknown } | null;
    const body = JSON.stringify({
      // Server errors reach the client with a generic message and a digest that
      // matches the server log entry; client errors carry their own message.
      message:
        typeof e?.message === "string" ? e.message.slice(0, 300) : String(error).slice(0, 300),
      digest: typeof e?.digest === "string" ? e.digest : undefined,
      path: window.location.pathname,
      boundary,
    });
    if (!navigator.sendBeacon?.("/api/client-errors", body)) {
      void fetch("/api/client-errors", { method: "POST", body, keepalive: true }).catch(() => {});
    }
  } catch {}
}

export function ErrorView({
  error,
  retry,
  boundary,
  home,
}: {
  error: unknown;
  retry: () => void;
  boundary: string;
  home: { href: string; label: string };
}) {
  useEffect(() => {
    reportClientError(error, boundary);
  }, [error, boundary]);

  const digest =
    error && typeof error === "object" && "digest" in error && typeof error.digest === "string"
      ? error.digest
      : null;

  return (
    <section
      role="alert"
      className="a-glass-strong mx-auto my-10 w-full max-w-xl rounded-[28px] p-8 md:my-16 md:p-12"
    >
      <p className="a-chip">Error</p>
      <h1 className="t-section mt-5">Something went wrong.</h1>
      <p className="text-ink-2 mt-4">
        This page couldn&apos;t load. Nothing was changed on your account. Try again, and if it
        keeps happening, contact support{digest ? " with the reference below" : ""}.
      </p>
      {digest ? <p className="text-ink-3 mt-3 font-mono text-xs">Reference: {digest}</p> : null}
      <div className="mt-8 flex flex-wrap gap-3">
        <button type="button" className="l-btn l-btn--primary" onClick={() => retry()}>
          Try again
        </button>
        <Link href={home.href} className="l-btn l-btn--secondary">
          {home.label}
        </Link>
      </div>
    </section>
  );
}
