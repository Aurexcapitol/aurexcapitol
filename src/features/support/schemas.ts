import { z } from "zod";

// Shared by the support forms and server actions. create_ticket() and
// post_ticket_message() in migration 1200 enforce the same rules.

export const CATEGORIES = [
  "DEPOSIT",
  "WITHDRAWAL",
  "CAPITAL_EXIT",
  "KYC",
  "ACCOUNT",
  "REFERRAL",
  "OTHER",
] as const;

const attachmentPath = z
  .string()
  .max(200)
  .optional()
  .transform((v) => (v ? v : undefined));

export const ticketSchema = z.object({
  category: z.enum(CATEGORIES, { error: "Choose what your request is about" }),
  subject: z
    .string({ error: "Write a short subject" })
    .trim()
    .min(3, "Write a short subject")
    .max(140, "Keep the subject under 140 characters"),
  body: z
    .string({ error: "Describe the issue" })
    .trim()
    .min(10, "Describe the issue in at least 10 characters")
    .max(5000, "Keep it under 5,000 characters"),
  related: z
    .string()
    .optional()
    .transform((v, ctx) => {
      if (!v) return undefined;
      const m = /^([dw]):([0-9a-f-]{36})$/i.exec(v);
      if (!m) {
        ctx.addIssue({ code: "custom", message: "Choose a transaction from the list" });
        return z.NEVER;
      }
      return { kind: m[1] as "d" | "w", id: m[2] };
    }),
  attachmentPath,
});

export const replySchema = z.object({
  ticketId: z.uuid(),
  body: z
    .string({ error: "Write a message" })
    .trim()
    .min(1, "Write a message")
    .max(5000, "Keep it under 5,000 characters"),
  attachmentPath,
});
