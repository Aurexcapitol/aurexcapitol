// Transactional emails for the outbox worker (spec 2.12). Pure functions:
// template name + the JSON payload the database queued -> subject/text/html.
// Every payload also carries title, body and link (added by public.notify()).

export type EmailPayload = Record<string, unknown>;
export type RenderedEmail = { subject: string; text: string; html: string };

type Row = [label: string, value: string];
type Spec = {
  subject: string;
  heading: string;
  intro: string;
  rows?: Row[];
  note?: string;
  cta?: { label: string; href: string };
};

const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));

const usd = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n)
    ? n.toLocaleString("en-US", { style: "currency", currency: "USD" })
    : "—";
};

const utc = (v: unknown) => {
  const d = new Date(str(v));
  if (Number.isNaN(d.getTime())) return "—";
  return `${d.toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  })} UTC`;
};

const shortHash = (v: unknown) => {
  const s = str(v);
  return s.length > 20 ? `${s.slice(0, 10)}…${s.slice(-8)}` : s;
};

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Absolute https/http link inside the app, or the dashboard if the path is odd. */
function appLink(appUrl: string, path: unknown): string {
  const p = str(path);
  const safe = p.startsWith("/") && !p.startsWith("//") ? p : "/dashboard";
  return new URL(safe, appUrl).toString();
}

function spec(template: string, p: EmailPayload, appUrl: string): Spec {
  const link = appLink(appUrl, p.link);
  const wallet = `${str(p.coin)} on ${str(p.network)}, ending ${str(p.wallet_tail)}`;
  const topUp = p.top_up === true;
  const notYou =
    "If you did not request this, contact support immediately and change your password.";

  switch (template) {
    case "confirm_signup": {
      const name = str(p.name).trim();
      return {
        subject: "Confirm your Aurex Capitol email",
        heading: "Confirm your email",
        intro: `${name ? `Welcome, ${name}. ` : ""}Confirm this address to activate your account. The link works once; open it on any device.`,
        note: "If you did not create an account, ignore this email and nothing will happen.",
        cta: { label: "Confirm email", href: link },
      };
    }
    case "reset_password":
      return {
        subject: "Reset your Aurex Capitol password",
        heading: "Reset your password",
        intro:
          "We received a request to reset your password. The link works once and signs you in so you can choose a new one.",
        note: "If you did not ask for this, ignore this email: your password stays the same.",
        cta: { label: "Choose a new password", href: link },
      };
    case "admin_signin_code":
      return {
        subject: `${str(p.code)} is your admin sign-in code`,
        heading: "Admin sign-in code",
        intro:
          "Use this code to finish signing in to the admin console. It expires in 10 minutes and works once.",
        rows: [
          ["Code", str(p.code)],
          ["Admin account", str(p.account)],
          ["Requested from", str(p.ip) || "unknown"],
          ["Time", utc(p.at)],
        ],
        note: "If nobody on your team is signing in right now, someone has the admin password: change it now and reset the account's two-factor.",
      };
    case "deposit_received":
      return {
        subject: topUp ? "We received your top-up" : "We received your deposit",
        heading: topUp ? "Top-up received" : "Deposit received",
        intro:
          "We are verifying your transfer on-chain, usually within 24 hours. We will email you again once it is approved.",
        rows: [
          ["Amount", usd(p.usd)],
          ["Sent as", `${str(p.coin)} on ${str(p.network)}`],
          ["Tier", str(p.package)],
          ["Transaction", shortHash(p.txid)],
        ],
        cta: { label: "View your deposit", href: link },
      };
    case "deposit_approved":
      return {
        subject: topUp ? "Your top-up is approved" : "Your deposit is approved",
        heading: topUp ? "Top-up approved" : "Deposit approved",
        intro:
          "Your funds are now in your locked principal. Profit accrues from the next 00:00 UTC run.",
        rows: [
          ["Credited", usd(p.usd)],
          ["Tier", str(p.package)],
        ],
        note:
          Number(p.usd) !== Number(p.claimed_usd)
            ? `The credited amount is what arrived on-chain. You reported ${usd(p.claimed_usd)}.`
            : undefined,
        cta: { label: "Open your dashboard", href: link },
      };
    case "deposit_rejected":
      return {
        subject: topUp ? "Your top-up was not approved" : "Your deposit was not approved",
        heading: "Deposit not approved",
        intro: "We could not approve this deposit.",
        rows: [
          ["Amount", usd(p.usd)],
          ["Transaction", shortHash(p.txid)],
          ["Reason", str(p.reason)],
        ],
        note: "If you think this is a mistake, open a support request and include the transaction hash.",
        cta: { label: "Contact support", href: link },
      };
    case "withdrawal_requested":
      return {
        subject: "Withdrawal requested",
        heading: "Withdrawal requested",
        intro: "We have received your withdrawal request. Payouts are sent within 24 to 48 hours.",
        rows: [
          ["Amount", usd(p.usd)],
          ["Network fee", usd(p.fee)],
          ["You receive", usd(p.net)],
          ["To", wallet],
        ],
        note: notYou,
        cta: { label: "View withdrawals", href: link },
      };
    case "withdrawal_paid": {
      const exit = p.is_exit === true;
      const explorer = str(p.explorer_url);
      return {
        subject: exit ? "Your capital exit has been paid" : "Your withdrawal has been sent",
        heading: exit ? "Capital exit paid" : "Withdrawal sent",
        intro: "The payout has been sent to your whitelisted wallet.",
        rows: [
          ["Amount sent", usd(p.net)],
          ["To", wallet],
          ["Transaction", shortHash(p.txid)],
        ],
        cta: explorer.startsWith("https://")
          ? { label: "View on block explorer", href: explorer }
          : { label: "View withdrawals", href: link },
      };
    }
    case "withdrawal_rejected":
      return {
        subject:
          p.is_exit === true
            ? "Your capital exit payout is on hold"
            : "Your withdrawal was not processed",
        heading: p.is_exit === true ? "Payout on hold" : "Withdrawal not processed",
        intro: str(p.body),
        rows: [
          ["Amount", usd(p.usd)],
          ["Reason", str(p.reason)],
        ],
        cta: { label: p.is_exit === true ? "Contact support" : "View withdrawals", href: link },
      };
    case "cycle_completed":
      return {
        subject: "Your cycle profit is ready to withdraw",
        heading: "Cycle complete",
        intro: str(p.body),
        rows: [
          ["Cycle profit", usd(p.profit)],
          ...(Number(p.referral) > 0 ? ([["Referral commission", usd(p.referral)]] as Row[]) : []),
          ["Withdrawable now", usd(p.withdrawable)],
          ["Principal rolling over", usd(p.principal)],
        ],
        cta: { label: "Withdraw", href: link },
      };
    case "exit_requested":
      return {
        subject: "Capital exit requested",
        heading: "Capital exit requested",
        intro: "Profit accrual on your investment has stopped and your notice period has started.",
        rows: [
          ["Principal", usd(p.principal)],
          ["Unlocks", utc(p.unlocks_at)],
          ["Cancel until", utc(p.cancel_until)],
        ],
        note: notYou,
        cta: { label: "Manage your exit", href: link },
      };
    case "exit_cancelled":
      return {
        subject: "Capital exit cancelled",
        heading: "Capital exit cancelled",
        intro: `Your ${str(p.package)} investment is active again. Profit accrues from the next 00:00 UTC run.`,
        rows: [["Principal", usd(p.principal)]],
        cta: { label: "Open your dashboard", href: link },
      };
    case "exit_matured":
      return {
        subject: "Your capital exit is ready",
        heading: "Capital exit ready",
        intro:
          "Your notice period has ended. We are sending your principal and prior profit to your whitelisted wallet.",
        rows: [
          ["Amount", usd(p.usd)],
          ["To", wallet],
        ],
        cta: { label: "View payout", href: link },
      };
    case "kyc_approved":
      return {
        subject: "Your identity is verified",
        heading: "Identity verified",
        intro: "Your identity is verified. Withdrawals and VIP tiers are now open to you.",
        cta: { label: "Open your dashboard", href: link },
      };
    case "kyc_rejected":
      return {
        subject: "Identity verification not approved",
        heading: "Verification not approved",
        intro: "We could not verify your identity from the documents you sent.",
        rows: [["Reason", str(p.reason)]],
        note: "You can correct this and submit again at any time.",
        cta: { label: "Resubmit documents", href: link },
      };
    case "payout_wallet_changed":
      return {
        subject: p.first_set === true ? "Payout wallet added" : "Your payout wallet was changed",
        heading: p.first_set === true ? "Payout wallet added" : "Payout wallet changed",
        intro:
          "For your security, withdrawals are paused for 24 hours after any change to your payout wallet.",
        rows: [
          ["Wallet", `${str(p.coin)} on ${str(p.network)}, ending ${str(p.address_tail)}`],
          ["Withdrawals unlock", utc(p.unlocks_at)],
        ],
        note: "If you did not make this change, contact support immediately and change your password.",
        cta: { label: "Review your settings", href: link },
      };
    case "ticket_reply":
      return {
        subject: `Support replied: ${str(p.subject)}`,
        heading: "Support replied",
        intro: `Re: ${str(p.subject)}`,
        note: str(p.excerpt),
        cta: { label: "Read the reply", href: link },
      };
    default:
      return {
        subject: str(p.title) || "Account update",
        heading: str(p.title) || "Account update",
        intro: str(p.body),
        cta: { label: "Open your dashboard", href: link },
      };
  }
}

export function renderEmail(
  template: string,
  payload: EmailPayload,
  opts: { appUrl: string; appName: string },
): RenderedEmail {
  const s = spec(template, payload, opts.appUrl);
  const rows = s.rows?.filter(([, v]) => v !== "") ?? [];

  const text = [
    s.heading,
    "",
    s.intro,
    ...(rows.length ? ["", ...rows.map(([k, v]) => `${k}: ${v}`)] : []),
    ...(s.note ? ["", s.note] : []),
    ...(s.cta ? ["", `${s.cta.label}: ${s.cta.href}`] : []),
    "",
    `${opts.appName} · Returns are variable and not guaranteed. Capital is at risk.`,
  ].join("\n");

  const rowHtml = rows
    .map(
      ([k, v]) =>
        `<tr><td style="padding:8px 0;border-top:1px solid #1E293B;font-size:13px;color:#94A3B8">${escapeHtml(k)}</td>` +
        `<td style="padding:8px 0;border-top:1px solid #1E293B;font-size:13px;color:#F8FAFC;text-align:right;word-break:break-all">${escapeHtml(v)}</td></tr>`,
    )
    .join("");

  const html = `<!doctype html>
<html>
  <body style="margin:0;padding:24px;background:#090D16;font-family:Arial,Helvetica,sans-serif;color:#E5E7EB">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;margin:0 auto;background:#111827;border:1px solid #1E293B;border-radius:14px">
      <tr><td style="padding:32px">
        <p style="margin:0 0 4px;font-size:12px;letter-spacing:2px;text-transform:uppercase;color:#10B981">${escapeHtml(opts.appName)}</p>
        <h1 style="margin:0 0 16px;font-size:20px;color:#F8FAFC">${escapeHtml(s.heading)}</h1>
        <p style="margin:0 0 20px;font-size:14px;line-height:22px;color:#CBD5E1">${escapeHtml(s.intro)}</p>
        ${rows.length ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 20px">${rowHtml}</table>` : ""}
        ${s.note ? `<p style="margin:0 0 20px;font-size:13px;line-height:20px;color:#94A3B8">${escapeHtml(s.note)}</p>` : ""}
        ${
          s.cta
            ? `<a href="${escapeHtml(s.cta.href)}" style="display:inline-block;background:#10B981;color:#090D16;font-weight:bold;font-size:14px;text-decoration:none;padding:12px 20px;border-radius:8px">${escapeHtml(s.cta.label)}</a>`
            : ""
        }
        <p style="margin:24px 0 0;font-size:12px;line-height:18px;color:#64748B">Returns are variable and not guaranteed. Capital is at risk. This is a service email about your account.</p>
      </td></tr>
    </table>
  </body>
</html>`;

  return { subject: s.subject, text, html };
}
