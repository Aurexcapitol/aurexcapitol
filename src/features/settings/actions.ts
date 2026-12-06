"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { disableTotp } from "@/features/auth/actions";
import { requireUser } from "@/features/auth/session";
import { kickOutbox } from "@/features/notifications/kick";
import { friendlyDbError } from "@/features/packages/errors";
import { rateLimit } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { KYC_FILE_TYPES, KYC_MAX_BYTES, kycSchema, nameSchema, walletSchema } from "./schemas";

export type SettingsState = {
  ok?: boolean;
  message?: string;
  fieldErrors?: Partial<Record<string, string>>;
};

const TOO_MANY = "Too many attempts. Please wait a few minutes.";

function limited(userId: string, action: string, limit: number, windowMs: number) {
  return !rateLimit(`${action}:${userId}`, limit, windowMs).allowed;
}

function firstErrors(error: z.ZodError): SettingsState["fieldErrors"] {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    out[key] ??= issue.message;
  }
  return out;
}

// ---------------------------------------------------------------------------
// KYC: one signed upload URL per document, for a server-chosen path in the
// private kyc-docs bucket (spec 2.11, 3.13). The browser never picks a path.
// ---------------------------------------------------------------------------
export async function createKycUpload(
  type: string,
  size: number,
): Promise<{ path: string; token: string } | { error: string }> {
  const user = await requireUser("/dashboard/settings");
  const ext = KYC_FILE_TYPES[type];
  if (!ext) return { error: "Use a JPG, PNG, WebP, HEIC or PDF file." };
  if (!(size > 0 && size <= KYC_MAX_BYTES)) return { error: "Each file must be under 10 MB." };
  if (limited(user.id, "kyc-upload", 15, 15 * 60_000)) return { error: TOO_MANY };

  const path = `${user.id}/${crypto.randomUUID()}.${ext}`;
  const { data, error } = await createAdminClient()
    .storage.from("kyc-docs")
    .createSignedUploadUrl(path);
  if (error || !data) return { error: "Couldn't prepare the upload. Please try again." };
  return { path: data.path, token: data.token };
}

export async function submitKyc(_prev: SettingsState, formData: FormData): Promise<SettingsState> {
  const user = await requireUser("/dashboard/settings");
  if (limited(user.id, "kyc", 5, 15 * 60_000)) return { message: TOO_MANY };

  const parsed = kycSchema.safeParse({
    legalName: formData.get("legalName"),
    dob: formData.get("dob"),
    country: formData.get("country"),
    idType: formData.get("idType"),
    frontPath: formData.get("frontPath") || undefined,
    backPath: formData.get("backPath") || undefined,
    selfiePath: formData.get("selfiePath") || undefined,
  });
  if (!parsed.success) return { fieldErrors: firstErrors(parsed.error) };
  const d = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_kyc", {
    p_legal_name: d.legalName,
    p_dob: d.dob,
    p_country: d.country,
    p_id_type: d.idType,
    p_front_path: d.frontPath,
    p_back_path: d.idType === "PASSPORT" ? "" : (d.backPath ?? ""),
    p_selfie_path: d.selfiePath,
  });
  if (error) {
    return { message: friendlyDbError(error.message, "We couldn't submit your documents.") };
  }

  kickOutbox(); // email + Telegram right after the response
  revalidatePath("/dashboard", "layout");
  return { ok: true, message: "Documents submitted. We'll email you once they're reviewed." };
}

// ---------------------------------------------------------------------------
// Payout wallet (spec 1.6, 3.5, 3.8)
// ---------------------------------------------------------------------------
export async function changePayoutWallet(
  _prev: SettingsState,
  formData: FormData,
): Promise<SettingsState> {
  const user = await requireUser("/dashboard/settings");
  if (limited(user.id, "wallet", 5, 15 * 60_000)) return { message: TOO_MANY };

  const parsed = walletSchema.safeParse({
    rail: formData.get("rail"),
    address: formData.get("address"),
    confirm: formData.get("confirm") ?? undefined,
  });
  if (!parsed.success) return { fieldErrors: firstErrors(parsed.error) };
  const { rail, address } = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase.rpc("change_payout_wallet", {
    p_coin: rail.coin,
    p_network: rail.network,
    p_address: address,
  });
  if (error) {
    return { message: friendlyDbError(error.message, "We couldn't save your payout wallet.") };
  }

  kickOutbox(); // email + Telegram right after the response
  revalidatePath("/dashboard", "layout");
  return {
    ok: true,
    message:
      "Wallet saved. Withdrawals unlock in 24 hours, and we've emailed you about the change.",
  };
}

// ---------------------------------------------------------------------------
// Profile and two-factor
// ---------------------------------------------------------------------------
export async function updateName(_prev: SettingsState, formData: FormData): Promise<SettingsState> {
  const user = await requireUser("/dashboard/settings");
  if (limited(user.id, "name", 10, 15 * 60_000)) return { message: TOO_MANY };

  const parsed = nameSchema.safeParse({ fullName: formData.get("fullName") });
  if (!parsed.success) return { fieldErrors: firstErrors(parsed.error) };

  // RLS + column grant: an investor may update only their own full_name.
  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ full_name: parsed.data.fullName })
    .eq("id", user.id);
  if (error) return { message: "We couldn't save your name. Please try again." };

  revalidatePath("/dashboard", "layout");
  return { ok: true, message: "Name saved." };
}

export async function turnOffTwoFactor(): Promise<SettingsState> {
  const user = await requireUser("/dashboard/settings");
  if (limited(user.id, "totp-off", 5, 15 * 60_000)) return { message: TOO_MANY };
  const result = await disableTotp();
  if (result.ok) revalidatePath("/dashboard/settings");
  return { ok: result.ok, message: result.message };
}
