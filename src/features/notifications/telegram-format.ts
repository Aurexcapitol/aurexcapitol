import { escapeHtml } from "./email-templates";

// Operator alerts for the admin Telegram chat (spec 2.12). Pure: alert kind +
// payload -> message text in Telegram's HTML parse mode.

type Payload = Record<string, unknown>;

const s = (v: unknown) => escapeHtml(v === null || v === undefined ? "—" : String(v));

const usd = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n)
    ? n.toLocaleString("en-US", { style: "currency", currency: "USD" })
    : "—";
};

const who = (p: Payload) =>
  p.user_name ? `${s(p.user_name)} (${s(p.user_email)})` : s(p.user_email);

const code = (v: unknown) => `<code>${s(v)}</code>`;

export function formatAlert(kind: string, p: Payload, appUrl: string): string {
  const admin = (path: string) => `${appUrl.replace(/\/$/, "")}${path}`;
  const lines = (title: string, body: string[], path = "/admin") =>
    [`<b>${title}</b>`, ...body, `<a href="${escapeHtml(admin(path))}">Open console</a>`].join(
      "\n",
    );

  switch (kind) {
    case "NEW_DEPOSIT":
      return lines(p.top_up === true ? "💰 New top-up to review" : "💰 New deposit to review", [
        `${who(p)}`,
        `${usd(p.usd)} · ${s(p.coin_amount)} ${s(p.coin)} on ${s(p.network)} · ${s(p.package)}`,
        `TXID ${code(p.txid)}`,
      ]);
    case "NEW_WITHDRAWAL":
      return lines("📤 Withdrawal requested", [
        `${who(p)}`,
        `${usd(p.usd)} gross · ${usd(p.net)} net · ${s(p.coin)} ${s(p.network)}`,
        `To ${code(p.wallet)}`,
      ]);
    case "EXIT_PAYOUT_DUE":
      return lines("🏁 Capital exit payout due", [
        `${who(p)}`,
        `${usd(p.usd)} · ${s(p.coin)} ${s(p.network)}`,
        `To ${code(p.wallet)}`,
      ]);
    case "CAPITAL_EXIT_REQUESTED":
      return lines("⚠️ Capital exit requested", [
        `${who(p)} · ${s(p.package)}`,
        `Principal ${usd(p.principal)} · withdrawable ${usd(p.withdrawable)}`,
        `Unlocks ${s(p.unlocks_at)}`,
      ]);
    case "CAPITAL_EXIT_CANCELLED":
      return lines("↩️ Capital exit cancelled", [
        `${who(p)} · ${s(p.package)} · ${usd(p.principal)}`,
      ]);
    case "KYC_SUBMITTED":
      return lines("🪪 KYC submitted", [`${who(p)}`, `${s(p.id_type)} · ${s(p.country)}`]);
    case "NEW_TICKET":
      return lines("💬 New support request", [`${who(p)}`, `[${s(p.category)}] ${s(p.subject)}`]);
    case "TICKET_MESSAGE":
      return lines("💬 Investor replied", [`${who(p)}`, `Re: ${s(p.subject)}`, `${s(p.excerpt)}`]);
    case "CRON_FAILED":
      return lines("🚨 Daily profit run FAILED", [
        `Run date ${s(p.run_date)} (${s(p.triggered_by)})`,
        `Error: ${code(p.error)}`,
        "Retry it from the console once fixed.",
      ]);
    case "EXIT_BLOCKED_NO_WALLET":
      return lines("⚠️ Capital exit matured but has no payout wallet", [
        `${who(p)}`,
        `Principal ${usd(p.principal)}, unlocked ${s(p.unlocked_at)}`,
        "Ask the investor to add a wallet in Settings. It is retried at every run.",
      ]);
    case "CRON_SKIPPED":
      return lines("⏸ Daily profit run skipped (profits paused)", [
        `Run date ${s(p.run_date)}. Cycle timers stayed frozen.`,
      ]);
    case "APP_ERROR":
      return lines("🛑 Application error", [
        `${s(p.method)} ${s(p.path)}`,
        `${s(p.where)}`,
        `Error: ${code(p.error)}`,
        "Repeats are muted for 15 minutes. Full stack in the server logs.",
      ]);
    default:
      return lines(`ℹ️ ${s(kind)}`, [code(JSON.stringify(p))]);
  }
}
