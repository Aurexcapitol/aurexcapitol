import "server-only";
import { createPublicClient } from "@/lib/supabase/public";
import { log, serializeError } from "@/lib/log";
import { NO_CONTACTS, toSupportContacts, type SupportContacts } from "./contact-links";

/**
 * The public WhatsApp / Telegram support contacts, read with the anonymous
 * key (both columns are granted to anon). Never throws: the chat button
 * simply hides when nothing is configured or the read fails.
 */
export async function getSupportContacts(): Promise<SupportContacts> {
  try {
    const { data, error } = await createPublicClient()
      .from("system_settings")
      .select("support_whatsapp_url, support_telegram_url")
      .maybeSingle();
    if (error) throw error;
    return toSupportContacts(data?.support_whatsapp_url, data?.support_telegram_url);
  } catch (error) {
    log.error("support.contacts.failed", { err: serializeError(error) });
    return NO_CONTACTS;
  }
}
