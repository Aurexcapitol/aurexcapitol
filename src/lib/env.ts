import { z } from "zod";

/**
 * Environment access, validated lazily so `next build` works without secrets.
 * Public values are inlined by Next at build time, so they must be read with
 * literal `process.env.NEXT_PUBLIC_*` expressions.
 */

// Supabase's new API keys (sb_publishable_… / sb_secret_…) and the legacy JWT
// keys (anon / service_role) are interchangeable here; the new names win.
const publicSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1),
  NEXT_PUBLIC_APP_URL: z.url().default("http://localhost:3000"),
  NEXT_PUBLIC_APP_NAME: z.string().default("Aurex Capitol"),
});

const serverSchema = z.object({
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
  CRON_SECRET: z.string().min(32, "CRON_SECRET must be at least 32 characters").optional(),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  SMTP_FROM: z.string().optional(),
  TELEGRAM_BOT_TOKEN: z.string().optional(),
  TELEGRAM_ADMIN_CHAT_ID: z.string().optional(),
  // The one inbox that receives admin sign-in codes (never the admin's own address).
  ADMIN_OTP_EMAIL: z.email().default("aurexcapital02@gmail.com"),
});

export type PublicEnv = z.infer<typeof publicSchema>;
export type ServerEnv = z.infer<typeof serverSchema>;

let publicCache: PublicEnv | undefined;
let serverCache: ServerEnv | undefined;

function formatIssues(error: z.ZodError) {
  return error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
}

export function publicEnv(): PublicEnv {
  if (publicCache) return publicCache;
  const parsed = publicSchema.safeParse({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY:
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL || undefined,
    NEXT_PUBLIC_APP_NAME: process.env.NEXT_PUBLIC_APP_NAME || undefined,
  });
  if (!parsed.success) {
    throw new Error(`Invalid public environment: ${formatIssues(parsed.error)}`);
  }
  publicCache = parsed.data;
  return publicCache;
}

/** The server key: SUPABASE_SECRET_KEY (sb_secret_…) or the legacy service_role JWT. */
export function serviceKey(): string | undefined {
  return process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || undefined;
}

/** Server-only secrets. Importing modules must also import "server-only". */
export function serverEnv(): ServerEnv {
  if (typeof window !== "undefined") {
    throw new Error("serverEnv() must never run in the browser");
  }
  if (serverCache) return serverCache;
  const parsed = serverSchema.safeParse({
    ...process.env,
    SUPABASE_SERVICE_ROLE_KEY: serviceKey(),
    CRON_SECRET: process.env.CRON_SECRET || undefined,
    ADMIN_OTP_EMAIL: process.env.ADMIN_OTP_EMAIL || undefined,
  });
  if (!parsed.success) {
    throw new Error(`Invalid server environment: ${formatIssues(parsed.error)}`);
  }
  serverCache = parsed.data;
  return serverCache;
}
