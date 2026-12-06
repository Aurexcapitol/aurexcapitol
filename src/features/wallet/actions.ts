"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/features/auth/session";
import { kickOutbox } from "@/features/notifications/kick";
import { friendlyDbError } from "@/features/packages/errors";
import { rateLimit } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";

export type WalletActionState = { ok?: boolean; message?: string };

function tooMany(userId: string, action: string) {
  return !rateLimit(`${action}:${userId}`, 10, 15 * 60_000).allowed;
}

const amountSchema = z
  .string()
  .trim()
  .regex(/^\d+(\.\d{1,2})?$/, "Enter an amount in dollars and cents, e.g. 250 or 250.50");

export async function requestWithdrawal(
  _prev: WalletActionState,
  formData: FormData,
): Promise<WalletActionState> {
  const user = await requireUser("/dashboard/withdrawals");
  if (tooMany(user.id, "withdraw")) {
    return { message: "Too many attempts. Please wait a few minutes." };
  }

  const parsed = amountSchema.safeParse(formData.get("amount"));
  if (!parsed.success) return { message: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { error } = await supabase.rpc("request_withdrawal", { p_amount: Number(parsed.data) });
  if (error) {
    return { message: friendlyDbError(error.message, "We couldn't request the withdrawal.") };
  }

  kickOutbox(); // email + Telegram right after the response
  revalidatePath("/dashboard", "layout");
  return { ok: true, message: "Withdrawal requested. Payouts are sent within 24–48 hours." };
}

export async function requestCapitalExit(
  _prev: WalletActionState,
  formData: FormData,
): Promise<WalletActionState> {
  const user = await requireUser("/dashboard/withdrawals");
  if (tooMany(user.id, "exit")) {
    return { message: "Too many attempts. Please wait a few minutes." };
  }
  if (formData.get("confirm") !== "on") {
    return { message: "Tick the box to confirm you understand what an exit does." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("request_capital_exit");
  if (error) return { message: friendlyDbError(error.message, "We couldn't request the exit.") };

  kickOutbox(); // email + Telegram right after the response
  revalidatePath("/dashboard", "layout");
  return { ok: true, message: "Capital exit requested. You can cancel it within 24 hours." };
}

export async function cancelCapitalExit(): Promise<WalletActionState> {
  const user = await requireUser("/dashboard/withdrawals");
  if (tooMany(user.id, "exit")) {
    return { message: "Too many attempts. Please wait a few minutes." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_capital_exit");
  if (error) return { message: friendlyDbError(error.message, "We couldn't cancel the exit.") };

  kickOutbox(); // email + Telegram right after the response
  revalidatePath("/dashboard", "layout");
  return { ok: true, message: "Capital exit cancelled. Your cycle continues." };
}
