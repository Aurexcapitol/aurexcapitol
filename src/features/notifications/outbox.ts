import "server-only";

import { createTransport } from "nodemailer";
import { publicEnv, serverEnv } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { renderEmail, type EmailPayload } from "./email-templates";
import { formatAlert } from "./telegram-format";
import { log } from "@/lib/log";

// Delivers the email_outbox and admin_alerts queues (migration 1100).
// The database is the source of truth: rows are claimed with SKIP LOCKED,
// so several processes can drain safely, and every failure is recorded and
// retried with backoff by finish_*(). Nothing here blocks a user request.

type Mailer = ReturnType<typeof createTransport>;

const BATCH = 20;
const MAX_ROUNDS = 5;
let mailer: Mailer | null | undefined;
let running: Promise<void> | null = null;
const warned = new Set<string>();

function warnOnce(key: string, message: string) {
  if (warned.has(key)) return;
  warned.add(key);
  log.warn("outbox.config", { message });
}

function getMailer(): Mailer | null {
  if (mailer !== undefined) return mailer;
  const env = serverEnv();
  if (!env.SMTP_HOST || !env.SMTP_FROM) {
    mailer = null;
    return mailer;
  }
  mailer = createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_PORT === 465,
    auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS ?? "" } : undefined,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });
  return mailer;
}

/**
 * Sends one email right away, outside the queue (sign-in codes can't wait for
 * the worker). Returns false when SMTP isn't configured.
 */
export async function sendEmailNow(msg: {
  to: string;
  subject: string;
  text: string;
  html: string;
}) {
  const transport = getMailer();
  if (!transport) return false;
  await transport.sendMail({ from: serverEnv().SMTP_FROM!, ...msg });
  return true;
}

function errorText(e: unknown) {
  return e instanceof Error ? e.message : String(e);
}

async function drainEmails() {
  const transport = getMailer();
  if (!transport) {
    warnOnce("smtp", "SMTP_HOST / SMTP_FROM not set: emails stay queued until configured.");
    return;
  }
  const { NEXT_PUBLIC_APP_URL: appUrl, NEXT_PUBLIC_APP_NAME: appName } = publicEnv();
  const from = serverEnv().SMTP_FROM!;
  const db = createAdminClient();

  for (let round = 0; round < MAX_ROUNDS; round++) {
    const { data, error } = await db.rpc("claim_email_outbox", { p_limit: BATCH });
    if (error) {
      log.error("outbox.claim_emails.failed", { error: error.message });
      return;
    }
    if (!data?.length) return;

    for (const row of data) {
      try {
        const mail = renderEmail(row.template, (row.payload ?? {}) as EmailPayload, {
          appUrl,
          appName,
        });
        await transport.sendMail({
          from,
          to: row.to_email,
          subject: mail.subject,
          text: mail.text,
          html: mail.html,
        });
        await db.rpc("finish_email_outbox", { p_id: row.id });
      } catch (e) {
        log.error("outbox.email.failed", {
          id: row.id,
          template: row.template,
          error: errorText(e),
        });
        await db.rpc("finish_email_outbox", { p_id: row.id, p_error: errorText(e) });
      }
    }
    if (data.length < BATCH) return;
  }
}

async function sendTelegram(token: string, chatId: string, text: string) {
  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      parse_mode: "HTML",
      link_preview_options: { is_disabled: true },
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`Telegram ${res.status}: ${detail.slice(0, 200)}`);
  }
}

async function drainAlerts() {
  const env = serverEnv();
  if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_ADMIN_CHAT_ID) {
    warnOnce(
      "telegram",
      "TELEGRAM_BOT_TOKEN / TELEGRAM_ADMIN_CHAT_ID not set: alerts stay queued.",
    );
    return;
  }
  const appUrl = publicEnv().NEXT_PUBLIC_APP_URL;
  const db = createAdminClient();

  for (let round = 0; round < MAX_ROUNDS; round++) {
    const { data, error } = await db.rpc("claim_admin_alerts", { p_limit: BATCH });
    if (error) {
      log.error("outbox.claim_alerts.failed", { error: error.message });
      return;
    }
    if (!data?.length) return;

    for (const row of data) {
      try {
        const text = formatAlert(row.kind, (row.payload ?? {}) as Record<string, unknown>, appUrl);
        await sendTelegram(env.TELEGRAM_BOT_TOKEN, env.TELEGRAM_ADMIN_CHAT_ID, text);
        await db.rpc("finish_admin_alert", { p_id: row.id });
      } catch (e) {
        log.error("outbox.alert.failed", { id: row.id, kind: row.kind, error: errorText(e) });
        await db.rpc("finish_admin_alert", { p_id: row.id, p_error: errorText(e) });
      }
    }
    if (data.length < BATCH) return;
  }
}

/** Sends everything that is due. Concurrent calls in one process share a run. */
export function drainOutboxes(): Promise<void> {
  if (running) return running;
  running = (async () => {
    try {
      await Promise.all([drainEmails(), drainAlerts()]);
    } catch (e) {
      log.error("outbox.drain.failed", { error: errorText(e) });
    } finally {
      running = null;
    }
  })();
  return running;
}
