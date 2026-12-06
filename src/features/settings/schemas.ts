import { z } from "zod";

// Shared by the settings forms (instant feedback) and the server actions.
// The database functions in migration 1000 remain the authority.

const BASE58 = /^[1-9A-HJ-NP-Za-km-z]+$/;
const EVM = new Set(["ERC20", "BEP20", "POLYGON", "ARBITRUM", "OPTIMISM", "BASE", "AVAXC"]);

/** Mirrors public.payout_address_valid(). */
export function payoutAddressValid(network: string, address: string): boolean {
  const n = network.toUpperCase();
  if (n === "TRC20" || n === "TRON")
    return /^T/.test(address) && address.length === 34 && BASE58.test(address);
  if (EVM.has(n)) return /^0x[0-9a-fA-F]{40}$/.test(address);
  if (n === "SOL" || n === "SPL" || n === "SOLANA") {
    return address.length >= 32 && address.length <= 44 && BASE58.test(address);
  }
  return /^[A-Za-z0-9]{20,128}$/.test(address);
}

/** A placeholder in the right shape for the chosen network. */
export function addressExample(network: string): string {
  const n = network.toUpperCase();
  if (n === "TRC20" || n === "TRON") return "T…  (34 characters)";
  if (EVM.has(n)) return "0x…  (42 characters)";
  return "Your wallet address";
}

export const walletSchema = z
  .object({
    rail: z
      .string()
      .regex(/^(USDT|USDC)\|[A-Za-z0-9]{2,30}$/, "Choose a payout network")
      .transform((v) => {
        const [coin, network] = v.split("|");
        return { coin: coin as "USDT" | "USDC", network };
      }),
    address: z.string().trim().min(1, "Paste your wallet address").max(128),
    confirm: z.literal("on", { error: "Confirm the wallet is yours and supports this network" }),
  })
  .superRefine((v, ctx) => {
    if (!payoutAddressValid(v.rail.network, v.address)) {
      ctx.addIssue({
        code: "custom",
        path: ["address"],
        message: `That is not a valid ${v.rail.network} address`,
      });
    }
  });

export const ID_TYPES = {
  PASSPORT: "Passport",
  NATIONAL_ID: "National ID card",
  DRIVERS_LICENSE: "Driver's licence",
} as const;
export type IdType = keyof typeof ID_TYPES;

/** Latest date of birth that is 18 or older today (UTC), as YYYY-MM-DD. */
export function adultCutoff(now = new Date()): string {
  const d = new Date(Date.UTC(now.getUTCFullYear() - 18, now.getUTCMonth(), now.getUTCDate()));
  return d.toISOString().slice(0, 10);
}

const kycPath = z.string().min(1).max(200);

/** The typed fields only, checked in the browser before any file uploads. */
export const kycFieldsSchema = z.object({
  legalName: z
    .string()
    .trim()
    .min(2, "Enter your full legal name as it appears on your ID")
    .max(120),
  dob: z
    .string({ error: "Enter your date of birth" })
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Enter your date of birth")
    .refine((v) => v > "1900-01-01", "Enter a valid date of birth")
    .refine((v) => v <= adultCutoff(), "You must be 18 or older to invest"),
  country: z
    .string({ error: "Choose your country of residence" })
    .regex(/^[A-Z]{2}$/, "Choose your country of residence"),
  idType: z.enum(["PASSPORT", "NATIONAL_ID", "DRIVERS_LICENSE"], {
    error: "Choose an ID document type",
  }),
});

export const kycSchema = kycFieldsSchema
  .extend({
    frontPath: kycPath,
    backPath: kycPath.optional(),
    selfiePath: kycPath,
  })
  .refine((v) => v.idType === "PASSPORT" || !!v.backPath, {
    path: ["backPath"],
    message: "Upload the back of your ID",
  });

export const nameSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your name").max(120),
});

export const KYC_FILE_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
  "application/pdf": "pdf",
};
export const KYC_MAX_BYTES = 10 * 1024 * 1024;
