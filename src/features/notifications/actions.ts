"use server";

import { z } from "zod";
import { requireUser } from "@/features/auth/session";
import { createClient } from "@/lib/supabase/server";

const ids = z.array(z.uuid()).max(100);

/** Marks the given notifications (or all, when none are given) as read. */
export async function markNotificationsRead(only?: string[]): Promise<{ ok: boolean }> {
  await requireUser("/dashboard");
  const parsed = only ? ids.safeParse(only) : null;
  if (parsed && !parsed.success) return { ok: false };

  const supabase = await createClient();
  const { error } = await supabase.rpc("mark_notifications_read", {
    p_ids: parsed?.data,
  });
  return { ok: !error };
}
