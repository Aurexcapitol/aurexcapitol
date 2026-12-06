"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/features/auth/session";
import { kickOutbox } from "@/features/notifications/kick";
import { getUsdRate } from "@/lib/rates";
import { rateLimit } from "@/lib/rate-limit";
import { clientIp, userAgent } from "@/lib/request";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { friendlyDbError } from "./errors";

export type ActionState = { ok?: boolean; message?: string; field?: string };

const uuid = z.uuid();

async function limited(userId: string, action: string, limit: number, windowMs: number) {
  return !rateLimit(`${action}:${userId}`, limit, windowMs).allowed;
}

// ---------------------------------------------------------------------------
// Step 1: accept the Variable Return & Risk Terms (spec 1.3)
// ---------------------------------------------------------------------------
export async function acceptRiskTerms(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireUser("/dashboard/packages");
  const packageId = uuid.safeParse(formData.get("packageId"));
  if (!packageId.success) return { message: "Choose a tier first." };
  if (formData.get("accept") !== "on") {
    return { message: "Tick the box to confirm you accept the terms.", field: "accept" };
  }
  if (await limited(user.id, "accept", 20, 15 * 60_000)) {
    return { message: "Too many attempts. Please wait a few minutes." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("reveal_deposit_wallets", {
    p_package_id: packageId.data,
    p_accept: true,
    p_user_agent: (await userAgent()) ?? undefined,
  });
  if (error) {
    return { message: friendlyDbError(error.message, "We couldn't record your acceptance.") };
  }

  // Attach the client IP server-side; the database never trusts one from the browser.
  const ip = await clientIp();
  const acceptanceId = (data as { acceptance_id?: string } | null)?.acceptance_id;
  if (ip && acceptanceId) {
    await createAdminClient()
      .from("risk_acceptances")
      .update({ ip })
      .eq("id", acceptanceId)
      .eq("user_id", user.id);
  }

  revalidatePath(`/dashboard/packages/${packageId.data}`);
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Proof screenshot: signed upload URL for a server-chosen path (spec 3.13)
// ---------------------------------------------------------------------------
const PROOF_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
  "application/pdf": "pdf",
};
const MAX_PROOF_BYTES = 10 * 1024 * 1024;

export async function createProofUpload(
  type: string,
  size: number,
): Promise<{ path: string; token: string } | { error: string }> {
  const user = await requireUser("/dashboard/packages");
  const ext = PROOF_TYPES[type];
  if (!ext) return { error: "Upload a JPG, PNG, WebP, HEIC or PDF file." };
  if (!(size > 0 && size <= MAX_PROOF_BYTES)) return { error: "The file must be under 10 MB." };
  if (await limited(user.id, "proof", 10, 15 * 60_000)) {
    return { error: "Too many uploads. Please wait a few minutes." };
  }

  const path = `${user.id}/${crypto.randomUUID()}.${ext}`;
  const { data, error } = await createAdminClient()
    .storage.from("deposit-proofs")
    .createSignedUploadUrl(path);
  if (error || !data) return { error: "Couldn't prepare the upload. Please try again." };
  return { path: data.path, token: data.token };
}

// ---------------------------------------------------------------------------
// Step 3: submit the deposit for review (spec 3.1 / 3.2)
// ---------------------------------------------------------------------------
const depositSchema = z.object({
  acceptanceId: uuid,
  walletId: uuid,
  amount: z
    .string()
    .trim()
    .regex(/^\d+(\.\d{1,10})?$/, "Enter the amount you sent, e.g. 1500 or 0.25")
    .refine((v) => Number(v) > 0, "Enter the amount you sent"),
  txid: z
    .string()
    .trim()
    .min(10, "Paste the full transaction hash")
    .max(128, "That transaction hash is too long")
    .regex(/^[A-Za-z0-9:_-]+$/, "A transaction hash has only letters, numbers and dashes"),
  proofPath: z.string().max(200).optional(),
});

export async function submitDeposit(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser("/dashboard/packages");
  if (await limited(user.id, "deposit", 10, 15 * 60_000)) {
    return { message: "Too many attempts. Please wait a few minutes." };
  }

  const parsed = depositSchema.safeParse({
    acceptanceId: formData.get("acceptanceId"),
    walletId: formData.get("walletId"),
    amount: formData.get("amount"),
    txid: formData.get("txid"),
    proofPath: formData.get("proofPath") || undefined,
  });
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { message: issue.message, field: String(issue.path[0] ?? "") };
  }
  const d = parsed.data;
  if (d.proofPath && !d.proofPath.startsWith(`${user.id}/`)) {
    return { message: "Upload the screenshot again." };
  }

  const admin = createAdminClient();
  const { data: wallet } = await admin
    .from("deposit_wallets")
    .select("coin_symbol")
    .eq("id", d.walletId)
    .eq("is_active", true)
    .maybeSingle();
  if (!wallet) return { message: "That deposit wallet is no longer available. Reload the page." };

  // Stablecoins are pegged; BTC/ETH get a live rate locked now, server-side.
  let rate = 1;
  let source: "STABLE_PEG" | "COINGECKO" | "BINANCE" = "STABLE_PEG";
  if (wallet.coin_symbol === "BTC" || wallet.coin_symbol === "ETH") {
    const live = await getUsdRate(wallet.coin_symbol, true);
    if (!live) {
      return { message: "Live prices are unavailable right now. Please try again in a minute." };
    }
    rate = live.rate;
    source = live.source;
  }

  const { error } = await admin.rpc("submit_deposit", {
    p_user_id: user.id,
    p_acceptance_id: d.acceptanceId,
    p_wallet_id: d.walletId,
    p_coin_amount: Number(d.amount),
    p_txid: d.txid,
    p_usd_rate: rate,
    p_rate_source: source,
    p_proof_path: d.proofPath,
  });
  if (error) {
    return {
      message: friendlyDbError(error.message, "We couldn't submit your deposit. Please try again."),
    };
  }

  kickOutbox(); // email + Telegram right after the response
  revalidatePath("/dashboard", "layout");
  redirect("/dashboard/packages?submitted=1");
}
