"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/features/auth/session";
import { kickOutbox } from "@/features/notifications/kick";
import { friendlyDbError } from "@/features/packages/errors";
import { KYC_FILE_TYPES, KYC_MAX_BYTES } from "@/features/settings/schemas";
import { rateLimit } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { replySchema, ticketSchema } from "./schemas";

export type SupportState = {
  ok?: boolean;
  message?: string;
  fieldErrors?: Partial<Record<string, string>>;
};

const TOO_MANY = "Too many attempts. Please wait a few minutes.";

function limited(userId: string, action: string, limit: number, windowMs: number) {
  return !rateLimit(`${action}:${userId}`, limit, windowMs).allowed;
}

function firstErrors(error: z.ZodError) {
  const out: Record<string, string> = {};
  for (const issue of error.issues) out[String(issue.path[0] ?? "form")] ??= issue.message;
  return out;
}

/** Signed upload for a screenshot, into the caller's own folder (spec 3.13). */
export async function createTicketUpload(
  type: string,
  size: number,
): Promise<{ path: string; token: string } | { error: string }> {
  const user = await requireUser("/dashboard/support");
  const ext = KYC_FILE_TYPES[type];
  if (!ext) return { error: "Attach a JPG, PNG, WebP, HEIC or PDF file." };
  if (!(size > 0 && size <= KYC_MAX_BYTES)) return { error: "The file must be under 10 MB." };
  if (limited(user.id, "ticket-upload", 15, 15 * 60_000)) return { error: TOO_MANY };

  const path = `${user.id}/${crypto.randomUUID()}.${ext}`;
  const { data, error } = await createAdminClient()
    .storage.from("ticket-attachments")
    .createSignedUploadUrl(path);
  if (error || !data) return { error: "Couldn't prepare the upload. Please try again." };
  return { path: data.path, token: data.token };
}

export async function createTicket(_prev: SupportState, formData: FormData): Promise<SupportState> {
  const user = await requireUser("/dashboard/support");
  if (limited(user.id, "ticket", 6, 15 * 60_000)) return { message: TOO_MANY };

  const parsed = ticketSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: firstErrors(parsed.error) };
  const d = parsed.data;

  const supabase = await createClient();
  const { data: id, error } = await supabase.rpc("create_ticket", {
    p_category: d.category,
    p_subject: d.subject,
    p_body: d.body,
    p_deposit_id: d.related?.kind === "d" ? d.related.id : undefined,
    p_withdrawal_id: d.related?.kind === "w" ? d.related.id : undefined,
    p_attachment_path: d.attachmentPath,
  });
  if (error || !id) {
    return { message: friendlyDbError(error?.message, "We couldn't send your request.") };
  }

  kickOutbox();
  revalidatePath("/dashboard/support");
  redirect(`/dashboard/support/${id}?sent=1`);
}

export async function postReply(_prev: SupportState, formData: FormData): Promise<SupportState> {
  const user = await requireUser("/dashboard/support");
  if (limited(user.id, "ticket-reply", 20, 15 * 60_000)) return { message: TOO_MANY };

  const parsed = replySchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: firstErrors(parsed.error) };
  const d = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase.rpc("post_ticket_message", {
    p_ticket_id: d.ticketId,
    p_body: d.body,
    p_attachment_path: d.attachmentPath,
  });
  if (error) return { message: friendlyDbError(error.message, "We couldn't send your message.") };

  kickOutbox();
  revalidatePath(`/dashboard/support/${d.ticketId}`);
  revalidatePath("/dashboard/support");
  return { ok: true };
}
