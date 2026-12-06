import { describe, expect, it } from "vitest";
import { formatPct, formatUsd, maskName, shortHash } from "./utils";

describe("formatUsd", () => {
  it("formats numbers and Postgres numeric strings", () => {
    expect(formatUsd(1234.5)).toBe("$1,234.50");
    expect(formatUsd("20")).toBe("$20.00");
  });
  it("returns a dash for empty or invalid values", () => {
    expect(formatUsd(null)).toBe("—");
    expect(formatUsd("abc")).toBe("—");
  });
});

describe("formatPct", () => {
  it("trims trailing zeros", () => {
    expect(formatPct(15)).toBe("15%");
    expect(formatPct("12.50")).toBe("12.5%");
  });
});

describe("maskName", () => {
  it("masks like the spec example", () => {
    expect(maskName("Martina")).toBe("M***a");
  });
  it("handles short and empty names", () => {
    expect(maskName("Al")).toBe("A***");
    expect(maskName("")).toBe("Investor");
  });
});

describe("shortHash", () => {
  it("shortens long hashes and keeps short ones", () => {
    expect(shortHash("0x1234567890abcdef")).toBe("0x1234…cdef");
    expect(shortHash("abc")).toBe("abc");
  });
});
