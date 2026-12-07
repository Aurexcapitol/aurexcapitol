// Public support contacts for the floating chat button. The database stores
// both as https:// links (clean_whatsapp / clean_telegram, migration
// 20261207000100); this turns them into something readable for the button.

export type SupportChannel = { url: string; label: string };
export type SupportContacts = {
  whatsapp: SupportChannel | null;
  telegram: SupportChannel | null;
};

export const NO_CONTACTS: SupportContacts = { whatsapp: null, telegram: null };

function safe(url: string | null | undefined, hosts: RegExp): URL | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    return u.protocol === "https:" && hosts.test(u.hostname) ? u : null;
  } catch {
    return null;
  }
}

export function whatsappChannel(url: string | null | undefined): SupportChannel | null {
  const u = safe(url, /^(wa\.me|api\.whatsapp\.com|chat\.whatsapp\.com|(www\.)?whatsapp\.com)$/i);
  if (!u) return null;
  const phone = u.hostname === "wa.me" ? u.pathname.slice(1) : (u.searchParams.get("phone") ?? "");
  if (/^\d{7,15}$/.test(phone)) return { url: u.toString(), label: `+${phone}` };
  if (u.hostname === "chat.whatsapp.com") return { url: u.toString(), label: "Join our chat" };
  return { url: u.toString(), label: "Message us" };
}

export function telegramChannel(url: string | null | undefined): SupportChannel | null {
  const u = safe(url, /^(t\.me|telegram\.me)$/i);
  if (!u) return null;
  const handle = u.pathname.slice(1).split("/")[0] ?? "";
  if (/^\+\d{7,15}$/.test(handle)) return { url: u.toString(), label: handle };
  if (/^[A-Za-z][A-Za-z0-9_]{4,31}$/.test(handle)) {
    return { url: u.toString(), label: `@${handle}` };
  }
  return { url: u.toString(), label: "Message us" };
}

export function toSupportContacts(
  whatsapp: string | null | undefined,
  telegram: string | null | undefined,
): SupportContacts {
  return { whatsapp: whatsappChannel(whatsapp), telegram: telegramChannel(telegram) };
}
