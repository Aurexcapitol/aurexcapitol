"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/features/auth/session";
import { kickOutbox } from "@/features/notifications/kick";
import { friendlyDbError } from "@/features/packages/errors";
import type { Json } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

// Thin wrappers over the 1400 admin functions. The database re-checks the
// admin role + aal2 session and every business rule; these validate shape,
// map errors, start email/Telegram delivery and refresh the console.

export type AdminResult = { ok: boolean; message: string };

const id = z.uuid();
const reason = z
  .string()
  .trim()
  .min(5, "Write a reason of at least 5 characters")
  .max(500, "Keep the reason under 500 characters");
const txid = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9:_-]{10,128}$/, "Paste the outgoing transaction hash");
const usd = z.coerce
  .number({ error: "Enter an amount" })
  .positive("Enter an amount above zero")
  .max(100_000_000, "That amount is too large");

function fail(error: z.ZodError | { message?: string } | null, fallback: string): AdminResult {
  if (error instanceof z.ZodError)
    return { ok: false, message: error.issues[0]?.message ?? fallback };
  return { ok: false, message: friendlyDbError(error?.message, fallback) };
}

function done(message: string, paths: string[] = ["/admin"]): AdminResult {
  kickOutbox();
  for (const p of paths) revalidatePath(p);
  return { ok: true, message };
}

export async function approveDeposit(
  depositId: string,
  confirmedUsd: string,
): Promise<AdminResult> {
  await requireAdmin("/admin");
  const parsed = z.object({ id, amount: usd }).safeParse({ id: depositId, amount: confirmedUsd });
  if (!parsed.success) return fail(parsed.error, "Check the amount.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_approve_deposit", {
    p_deposit_id: parsed.data.id,
    p_confirmed_usd: parsed.data.amount,
  });
  if (error) return fail(error, "The deposit could not be approved.");
  return done("Deposit approved. The investor has been notified.", ["/admin", "/admin/users"]);
}

export async function rejectDeposit(depositId: string, why: string): Promise<AdminResult> {
  await requireAdmin("/admin");
  const parsed = z.object({ id, reason }).safeParse({ id: depositId, reason: why });
  if (!parsed.success) return fail(parsed.error, "Check the reason.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_reject_deposit", {
    p_deposit_id: parsed.data.id,
    p_reason: parsed.data.reason,
  });
  if (error) return fail(error, "The deposit could not be rejected.");
  return done("Deposit rejected. The investor has been told why.");
}

export async function markPayoutPaid(withdrawalId: string, hash: string): Promise<AdminResult> {
  await requireAdmin("/admin");
  const parsed = z.object({ id, txid }).safeParse({ id: withdrawalId, txid: hash });
  if (!parsed.success) return fail(parsed.error, "Check the transaction hash.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_mark_withdrawal_paid", {
    p_withdrawal_id: parsed.data.id,
    p_txid: parsed.data.txid,
  });
  if (error) return fail(error, "The payout could not be marked paid.");
  return done("Marked paid. The investor has the transaction link.");
}

export async function rejectPayout(withdrawalId: string, why: string): Promise<AdminResult> {
  await requireAdmin("/admin");
  const parsed = z.object({ id, reason }).safeParse({ id: withdrawalId, reason: why });
  if (!parsed.success) return fail(parsed.error, "Check the reason.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_reject_withdrawal", {
    p_withdrawal_id: parsed.data.id,
    p_reason: parsed.data.reason,
  });
  if (error) return fail(error, "The payout could not be rejected.");
  return done("Payout rejected and the amount returned to withdrawable.");
}

export async function reviewKyc(
  submissionId: string,
  approve: boolean,
  why?: string,
): Promise<AdminResult> {
  await requireAdmin("/admin");
  const parsed = z
    .object({ id, approve: z.boolean(), reason: approve ? reason.optional() : reason })
    .safeParse({ id: submissionId, approve, reason: why || undefined });
  if (!parsed.success) return fail(parsed.error, "Check the reason.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_review_kyc", {
    p_submission_id: parsed.data.id,
    p_approve: parsed.data.approve,
    p_reason: parsed.data.reason,
  });
  if (error) return fail(error, "The review could not be saved.");
  return done(approve ? "Identity verified." : "Verification rejected. The investor can resubmit.");
}

export async function setProfitsPaused(paused: boolean): Promise<AdminResult> {
  await requireAdmin("/admin");
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_set_profits_paused", { p_paused: paused });
  if (error) return fail(error, "The setting could not be saved.");
  // The investor banner reads this on every dashboard render.
  revalidatePath("/dashboard", "layout");
  return done(
    paused
      ? "Daily profits paused. Cycle timers stay frozen until you resume."
      : "Daily profits resume at the next 00:00 UTC run.",
  );
}

export async function setMultiplier(value: string): Promise<AdminResult> {
  await requireAdmin("/admin");
  const parsed = z.coerce
    .number()
    .min(0, "Between 0.00x and 2.00x")
    .max(2, "Between 0.00x and 2.00x")
    .safeParse(value);
  if (!parsed.success) return fail(parsed.error, "Check the multiplier.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_set_multiplier", { p_value: parsed.data });
  if (error) return fail(error, "The multiplier could not be saved.");
  revalidatePath("/dashboard", "layout");
  return done(`Multiplier set to ${parsed.data.toFixed(2)}x from the next 00:00 UTC run.`);
}

const STATUSES = ["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"] as const;

export async function setTicketStatus(ticketId: string, status: string): Promise<AdminResult> {
  await requireAdmin("/admin");
  const parsed = z.object({ id, status: z.enum(STATUSES) }).safeParse({ id: ticketId, status });
  if (!parsed.success) return fail(parsed.error, "Choose a status.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_set_ticket_status", {
    p_ticket_id: parsed.data.id,
    p_status: parsed.data.status,
  });
  if (error) return fail(error, "The status could not be changed.");
  return done("Status updated.", ["/admin", `/admin/support/${parsed.data.id}`]);
}

export async function replyToTicket(ticketId: string, body: string): Promise<AdminResult> {
  await requireAdmin("/admin");
  const parsed = z
    .object({
      id,
      body: z.string().trim().min(1, "Write a reply").max(5000, "Keep it under 5,000 characters"),
    })
    .safeParse({ id: ticketId, body });
  if (!parsed.success) return fail(parsed.error, "Check the reply.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("post_ticket_message", {
    p_ticket_id: parsed.data.id,
    p_body: parsed.data.body,
  });
  if (error) return fail(error, "The reply could not be sent.");
  return done("Reply sent. The investor gets an email and an in-app notice.", [
    "/admin",
    `/admin/support/${parsed.data.id}`,
  ]);
}

const BUCKETS = ["PRINCIPAL", "ACCRUED_PROFIT", "WITHDRAWABLE", "PENDING_REFERRAL"] as const;

/** Reason-required manual adjustment (spec 3.12): one explicit ledger row. */
export async function adjustBalance(input: {
  userId: string;
  bucket: string;
  direction: string;
  amount: string;
  reason: string;
}): Promise<AdminResult> {
  await requireAdmin("/admin/users");
  const parsed = z
    .object({
      userId: id,
      bucket: z.enum(BUCKETS, { error: "Choose a balance" }),
      direction: z.enum(["CREDIT", "DEBIT"], { error: "Choose credit or debit" }),
      amount: usd,
      reason,
    })
    .safeParse(input);
  if (!parsed.success) return fail(parsed.error, "Check the adjustment.");
  const d = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_adjust_balance", {
    p_user_id: d.userId,
    p_bucket: d.bucket,
    p_direction: d.direction,
    p_amount: d.amount,
    p_reason: d.reason,
  });
  if (error) return fail(error, "The adjustment could not be saved.");
  return done(
    `${d.direction === "CREDIT" ? "Credited" : "Debited"}. New balance ${Number(data).toLocaleString("en-US", { style: "currency", currency: "USD" })}.`,
    ["/admin", "/admin/users", `/admin/users/${d.userId}`],
  );
}

export async function setPackageAccess(
  userId: string,
  packageId: string,
  grant: boolean,
): Promise<AdminResult> {
  await requireAdmin("/admin/users");
  const parsed = z.object({ userId: id, packageId: id }).safeParse({ userId, packageId });
  if (!parsed.success) return fail(parsed.error, "Invalid request.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_set_package_access", {
    p_user_id: parsed.data.userId,
    p_package_id: parsed.data.packageId,
    p_grant: grant,
  });
  if (error) return fail(error, "Access could not be changed.");
  return done(grant ? "Access granted." : "Access removed.", [
    `/admin/users/${parsed.data.userId}`,
  ]);
}

// ---- packages -----------------------------------------------------------------------

const COINS = ["USDT", "USDC", "BTC", "ETH"] as const;
const tierSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "The name needs 2 to 60 characters")
      .max(60, "The name needs 2 to 60 characters"),
    badge: z.string().trim().max(30, "Keep the badge under 30 characters"),
    description: z.string().trim().max(400, "Keep the description under 400 characters"),
    minDeposit: z.coerce
      .number({ error: "Enter a minimum deposit" })
      .positive("The minimum deposit must be above zero"),
    maxDeposit: z.union([
      z.literal(""),
      z.coerce.number({ error: "Enter a maximum or leave it empty" }).positive(),
    ]),
    cycleDays: z.coerce
      .number()
      .int("Use whole days")
      .min(1, "A cycle is 1 to 365 days")
      .max(365, "A cycle is 1 to 365 days"),
    targetPct: z.coerce
      .number({ error: "Enter a target return" })
      .gt(0, "The target return must be above 0%")
      .max(100, "The target return is at most 100%"),
    exitNoticeDays: z.coerce
      .number()
      .int("Use whole days")
      .min(0, "The exit notice is 0 to 90 days")
      .max(90, "The exit notice is 0 to 90 days"),
    coins: z.array(z.enum(COINS)).min(1, "Allow at least one coin"),
    isVip: z.boolean(),
    vipChat: z.boolean(),
    perks: z
      .array(z.string().trim().max(80, "Keep each perk under 80 characters"))
      .max(8, "List at most 8 perks"),
    visibility: z.enum(["PUBLIC", "SOLD_OUT", "HIDDEN_INVITE"]),
    sortOrder: z.coerce.number().int().min(-1000).max(10000),
  })
  .refine((t) => t.maxDeposit === "" || t.maxDeposit >= t.minDeposit, {
    message: "The maximum deposit cannot be below the minimum",
  })
  .refine((t) => t.isVip || !t.coins.some((c) => c === "BTC" || c === "ETH"), {
    message: "BTC and ETH deposits are for VIP tiers only",
  });

export type TierInput = z.input<typeof tierSchema>;

export async function saveTier(
  tierId: string | null,
  input: TierInput,
): Promise<AdminResult & { id?: string }> {
  await requireAdmin("/admin/packages");
  if (tierId !== null && !id.safeParse(tierId).success)
    return { ok: false, message: "Tier not found." };
  const parsed = tierSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error, "Check the tier details.");
  const t = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_save_package", {
    // null creates a new tier (the generated type cannot express a nullable uuid).
    p_id: tierId as string,
    p_data: {
      name: t.name,
      badge: t.badge,
      description: t.description,
      min_deposit: t.minDeposit,
      max_deposit: t.maxDeposit === "" ? null : t.maxDeposit,
      cycle_days: t.cycleDays,
      target_return_pct: t.targetPct,
      exit_notice_days: t.exitNoticeDays,
      allowed_coins: t.coins,
      is_vip: t.isVip,
      vip_chat_enabled: t.vipChat,
      perks: t.perks.filter(Boolean),
      visibility: t.visibility,
      sort_order: t.sortOrder,
    },
  });
  if (error) return fail(error, "The tier could not be saved.");
  revalidatePath("/", "layout");
  return {
    ...done(tierId ? "Tier saved. New deposits use these terms." : "Tier created.", [
      "/admin/packages",
      `/admin/packages/${data}`,
    ]),
    id: data,
  };
}

export async function deleteTier(tierId: string): Promise<AdminResult> {
  await requireAdmin("/admin/packages");
  if (!id.safeParse(tierId).success) return { ok: false, message: "Tier not found." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_delete_package", { p_id: tierId });
  if (error) return fail(error, "The tier could not be deleted.");
  revalidatePath("/", "layout");
  return done("Tier deleted.", ["/admin/packages"]);
}

// ---- daily engine ---------------------------------------------------------------------

export async function runProfitsFor(runDate: string): Promise<AdminResult> {
  await requireAdmin("/admin");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(runDate)) return { ok: false, message: "Pick a valid date." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_run_profits", { p_run_date: runDate });
  if (error) return fail(error, "The run could not be started.");
  const r = (data ?? {}) as {
    status?: string;
    error?: string;
    users_credited?: number;
    total_profit_usd?: number;
    cycles_completed?: number;
    exits_matured?: number;
  };
  revalidatePath("/admin");
  if (r.status === "FAILED") {
    return {
      ok: false,
      message: `The ${runDate} run failed again: ${r.error ?? "see the server log"}`,
    };
  }
  if (r.status === "SKIPPED_PAUSED") {
    return done(`Profits are paused, so ${runDate} was recorded as skipped.`);
  }
  return done(
    `${runDate} completed: ${r.users_credited ?? 0} credited, ${r.cycles_completed ?? 0} cycles ended, ${r.exits_matured ?? 0} exits matured.`,
  );
}

// ---- settings -------------------------------------------------------------------------

const SETTINGS_PATHS = ["/admin/settings"];

export type GeneralInput = {
  referralPct: string;
  minWithdrawal: string;
  whatsappUrl: string;
  telegramUrl: string;
  legalName: string;
  jurisdiction: string;
  supportEmail: string;
  supportWhatsapp: string;
  supportTelegram: string;
};

async function writeSettings(patch: Record<string, Json>, message: string) {
  const supabase = await createClient();
  const { data: current, error: readError } = await supabase.rpc("admin_get_settings");
  if (readError || !current) return fail(readError, "Settings could not be read.");
  const { error } = await supabase.rpc("admin_update_settings", {
    p_data: { ...(current as Record<string, Json>), ...patch },
  });
  if (error) return fail(error, "Settings could not be saved.");
  revalidatePath("/", "layout");
  return done(message, SETTINGS_PATHS);
}

export async function updateGeneralSettings(input: GeneralInput): Promise<AdminResult> {
  await requireAdmin("/admin/settings");
  return writeSettings(
    {
      referral_commission_pct: input.referralPct,
      min_withdrawal_usd: input.minWithdrawal,
      vip_chat_whatsapp_url: input.whatsappUrl,
      vip_chat_telegram_url: input.telegramUrl,
      legal_entity_name: input.legalName,
      jurisdiction: input.jurisdiction,
      support_email: input.supportEmail,
      support_whatsapp_url: input.supportWhatsapp,
      support_telegram_url: input.supportTelegram,
    },
    "Settings saved.",
  );
}

export async function setFeedEnabled(enabled: boolean): Promise<AdminResult> {
  await requireAdmin("/admin/settings");
  return writeSettings(
    { homepage_feed_enabled: enabled },
    enabled ? "The homepage payout feed is on." : "The homepage payout feed is off.",
  );
}

export async function setPayoutOnFeed(withdrawalId: string, show: boolean): Promise<AdminResult> {
  await requireAdmin("/admin/settings");
  if (!id.safeParse(withdrawalId).success) return { ok: false, message: "Payout not found." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_set_payout_on_feed", {
    p_withdrawal_id: withdrawalId,
    p_show: show,
  });
  if (error) return fail(error, "The payout could not be updated.");
  revalidatePath("/");
  return done(show ? "Shown on the homepage." : "Hidden from the homepage.", SETTINGS_PATHS);
}

export type NetworkInput = {
  coin: string;
  network: string;
  fee: string;
  explorerUrl: string;
  active: boolean;
};

export async function savePayoutNetwork(
  networkId: string | null,
  input: NetworkInput,
): Promise<AdminResult> {
  await requireAdmin("/admin/settings");
  if (networkId !== null && !id.safeParse(networkId).success)
    return { ok: false, message: "Network not found." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_save_payout_network", {
    p_id: networkId as string,
    p_data: {
      coin_symbol: input.coin,
      network: input.network,
      flat_fee_usd: input.fee,
      explorer_tx_url: input.explorerUrl,
      is_active: input.active,
    },
  });
  if (error) return fail(error, "The payout network could not be saved.");
  return done(networkId ? "Payout network saved." : "Payout network added.", SETTINGS_PATHS);
}

export type WalletInput = {
  coin: string;
  network: string;
  address: string;
  instructions: string;
  scope: string;
  active: boolean;
};

export async function saveDepositWallet(
  walletId: string | null,
  input: WalletInput,
): Promise<AdminResult> {
  await requireAdmin("/admin/settings");
  if (walletId !== null && !id.safeParse(walletId).success)
    return { ok: false, message: "Wallet not found." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_save_deposit_wallet", {
    p_id: walletId as string,
    p_data: {
      coin_symbol: input.coin,
      network: input.network,
      wallet_address: input.address,
      instructions: input.instructions,
      tier_scope: input.scope,
      is_active: input.active,
    },
  });
  if (error) return fail(error, "The wallet could not be saved.");
  return done(walletId ? "Deposit wallet saved." : "Deposit wallet added.", SETTINGS_PATHS);
}

export type TestimonialInput = {
  investorEmail: string;
  name: string;
  location: string;
  body: string;
  rating: string;
  consentDate: string;
  published: boolean;
  sortOrder: string;
};

export async function saveTestimonial(
  testimonialId: string | null,
  input: TestimonialInput,
): Promise<AdminResult> {
  await requireAdmin("/admin/settings");
  if (testimonialId !== null && !id.safeParse(testimonialId).success)
    return { ok: false, message: "Testimonial not found." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_save_testimonial", {
    p_id: testimonialId as string,
    p_data: {
      investor_email: input.investorEmail,
      author_display_name: input.name,
      author_location: input.location,
      body: input.body,
      rating: input.rating,
      consent_date: input.consentDate,
      is_published: input.published,
      sort_order: input.sortOrder,
    },
  });
  if (error) return fail(error, "The testimonial could not be saved.");
  revalidatePath("/");
  return done(testimonialId ? "Testimonial saved." : "Testimonial added.", SETTINGS_PATHS);
}

export async function deleteTestimonial(testimonialId: string): Promise<AdminResult> {
  await requireAdmin("/admin/settings");
  if (!id.safeParse(testimonialId).success) return { ok: false, message: "Testimonial not found." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_delete_testimonial", { p_id: testimonialId });
  if (error) return fail(error, "The testimonial could not be deleted.");
  revalidatePath("/");
  return done("Testimonial deleted.", SETTINGS_PATHS);
}
