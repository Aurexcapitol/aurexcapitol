import { describe, expect, it } from "vitest";
import { adultCutoff, kycSchema, payoutAddressValid, walletSchema } from "./schemas";

describe("payoutAddressValid (mirrors public.payout_address_valid)", () => {
  it("accepts a TRON address only on TRC20", () => {
    const tron = "TKayWa11etAddressForTestsXXXXXXXXX";
    expect(payoutAddressValid("TRC20", tron)).toBe(true);
    expect(payoutAddressValid("ERC20", tron)).toBe(false);
  });

  it("rejects base58-excluded characters in TRON addresses", () => {
    expect(payoutAddressValid("TRC20", "T0OIlWa11etAddressForTestsXXXXXXXX")).toBe(false);
  });

  it("accepts EVM addresses on EVM networks, any case", () => {
    const evm = "0xAbCdEf1111111111111111111111111111111111";
    expect(payoutAddressValid("ERC20", evm)).toBe(true);
    expect(payoutAddressValid("bep20", evm)).toBe(true);
    expect(payoutAddressValid("ERC20", "0x123")).toBe(false);
  });
});

describe("walletSchema", () => {
  it("splits the rail and trims the address", () => {
    const r = walletSchema.parse({
      rail: "USDC|ERC20",
      address: "  0x1111111111111111111111111111111111111111 ",
      confirm: "on",
    });
    expect(r.rail).toEqual({ coin: "USDC", network: "ERC20" });
    expect(r.address).toBe("0x1111111111111111111111111111111111111111");
  });

  it("flags an address that does not match the network", () => {
    const r = walletSchema.safeParse({
      rail: "USDT|TRC20",
      address: "0x1111111111111111111111111111111111111111",
      confirm: "on",
    });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0].path).toEqual(["address"]);
  });

  it("requires the ownership confirmation", () => {
    const r = walletSchema.safeParse({
      rail: "USDT|TRC20",
      address: "TKayWa11etAddressForTestsXXXXXXXXX",
    });
    expect(r.success).toBe(false);
  });
});

describe("kycSchema", () => {
  const base = {
    legalName: "Kay Tester",
    dob: "1990-05-01",
    country: "NG",
    idType: "PASSPORT",
    frontPath: "u/front.jpg",
    selfiePath: "u/selfie.jpg",
  };

  it("accepts a passport without a back image", () => {
    expect(kycSchema.safeParse(base).success).toBe(true);
  });

  it("needs the back of a national ID", () => {
    const r = kycSchema.safeParse({ ...base, idType: "NATIONAL_ID" });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0].path).toEqual(["backPath"]);
  });

  it("gives a readable error when no country was chosen", () => {
    const r = kycSchema.safeParse({ ...base, country: undefined });
    expect(r.error?.issues[0].message).toBe("Choose your country of residence");
  });

  it("enforces 18+ on the exact birthday", () => {
    const now = new Date("2026-12-06T12:00:00Z");
    expect(adultCutoff(now)).toBe("2008-12-06");
    expect(kycSchema.safeParse({ ...base, dob: "2010-01-01" }).success).toBe(false);
  });
});
