import { describe, expect, it } from "vitest";
import { passwordSchema, safeNext, signupSchema } from "./schemas";

describe("safeNext", () => {
  it("keeps same-origin relative paths", () => {
    expect(safeNext("/dashboard/packages")).toBe("/dashboard/packages");
  });
  it("blocks open redirects", () => {
    expect(safeNext("//evil.com")).toBe("/dashboard");
    expect(safeNext("https://evil.com")).toBe("/dashboard");
    expect(safeNext("/\\evil.com")).toBe("/dashboard");
    expect(safeNext(undefined, "/admin")).toBe("/admin");
  });
});

describe("passwordSchema", () => {
  it("requires length, lower, upper and digit", () => {
    expect(passwordSchema.safeParse("Short1A").success).toBe(false);
    expect(passwordSchema.safeParse("alllowercase1").success).toBe(false);
    expect(passwordSchema.safeParse("NoDigitsHere").success).toBe(false);
    expect(passwordSchema.safeParse("GoodPassw0rd").success).toBe(true);
  });
});

describe("signupSchema", () => {
  const base = {
    fullName: "Ada Lovelace",
    email: "ADA@Example.com ",
    password: "GoodPassw0rd",
    confirmPassword: "GoodPassw0rd",
    acceptTerms: "on",
  };
  it("normalises email", () => {
    const r = signupSchema.safeParse(base);
    expect(r.success && r.data.email).toBe("ada@example.com");
  });
  it("rejects mismatched passwords and missing consent", () => {
    expect(signupSchema.safeParse({ ...base, confirmPassword: "Other1234A" }).success).toBe(false);
    expect(signupSchema.safeParse({ ...base, acceptTerms: undefined }).success).toBe(false);
  });
});
