// Runs once when a Next.js server instance starts.

import type { Instrumentation } from "next";

export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.NEXT_PHASE === "phase-production-build") return;
  if (!process.env.SUPABASE_SECRET_KEY && !process.env.SUPABASE_SERVICE_ROLE_KEY) return;

  // Email + Telegram delivery (B5).
  const { startOutboxWorker } = await import("@/features/notifications/worker");
  startOutboxWorker();

  // Daily profit engine (B4): catch up missed dates now, then check every minute.
  const { startEngineScheduler } = await import("@/features/engine/scheduler");
  startEngineScheduler();
}

/** Every server error Next captures (render, route handler, server action, proxy). */
export const onRequestError: Instrumentation.onRequestError = async (err, request, context) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { reportServerError } = await import("@/lib/error-tracking");
  await reportServerError(err, {
    where: `${context.routerKind}:${context.routeType}:${context.routePath}`,
    path: request.path.split("?")[0],
    method: request.method,
    kind: context.renderSource,
  });
};
