/** "SAME_IP:REFERRER" -> "Same IP as referrer" (admin_user_flags). */
export function flagText(flag: string) {
  const [kind, rel] = flag.split(":");
  const what = kind === "SAME_IP" ? "IP" : "wallet";
  if (rel === "REFERRER") return `Same ${what} as referrer`;
  if (rel === "REFEREE") return `Same ${what} as a referral`;
  return `Shares ${what}`;
}
