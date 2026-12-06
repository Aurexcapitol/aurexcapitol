import "server-only";

import { drainOutboxes } from "./outbox";

const INTERVAL_MS = 20_000;

declare global {
  var __aurexOutboxTimer: ReturnType<typeof setInterval> | undefined;
}

/**
 * Background delivery loop for the single long-running Node server (PM2 on
 * the VPS, spec 4.1). Retries due rows every 20 s. Safe to call twice: dev
 * hot reloads reuse the existing timer.
 */
export function startOutboxWorker() {
  if (globalThis.__aurexOutboxTimer) return;
  const timer = setInterval(() => void drainOutboxes(), INTERVAL_MS);
  timer.unref?.();
  globalThis.__aurexOutboxTimer = timer;
  void drainOutboxes();
}
