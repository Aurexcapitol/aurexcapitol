export const REFERRAL_COOKIE = "aurex_ref";
/** Marks the session id that passed an admin email code (lets the proxy skip the TOTP prompt). */
export const ADMIN_EMAIL_MFA_COOKIE = "aurex_mfa_email";
export const ADMIN_EMAIL_MFA_MAX_AGE = 60 * 60 * 12; // matches admin_mfa_sessions (12 h)

export const REFERRAL_COOKIE_MAX_AGE = 60 * 60 * 24 * 30; // 30 days (spec 3.8)
