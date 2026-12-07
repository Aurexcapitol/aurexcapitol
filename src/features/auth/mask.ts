/** "aurexcapital02@gmail.com" -> "a•••••••••••02@gmail.com" (enough to recognise, not to harvest). */
export function maskEmail(email: string) {
  const [local = "", domain = ""] = email.split("@");
  if (!domain) return "•••";
  if (local.length <= 3) return `${local[0] ?? ""}••@${domain}`;
  return `${local[0]}${"•".repeat(Math.max(3, local.length - 3))}${local.slice(-2)}@${domain}`;
}
