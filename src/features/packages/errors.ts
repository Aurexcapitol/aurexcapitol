// Database functions raise "AX###: message". Show the message, never internals.
export function friendlyDbError(message: string | undefined, fallback: string): string {
  const m = message?.match(/AX\d{3}: (.+)$/s);
  if (!m) return fallback;
  const text = m[1].trim();
  return text.charAt(0).toUpperCase() + text.slice(1) + (/[.!?]$/.test(text) ? "" : ".");
}

export function dbErrorCode(message: string | undefined): string | null {
  return message?.match(/(AX\d{3}):/)?.[1] ?? null;
}
