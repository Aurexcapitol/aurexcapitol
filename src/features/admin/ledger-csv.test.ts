import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));

const { csvCell, parseLedgerFilters, filterQuery } = await import("./ledger-data");

describe("csvCell", () => {
  it("quotes commas, quotes and newlines", () => {
    expect(csvCell('a, "b"\nc')).toBe('"a, ""b""\nc"');
  });
  it("neutralises spreadsheet formulas", () => {
    expect(csvCell("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(csvCell("@cmd")).toBe("'@cmd");
    expect(csvCell("-1+2")).toBe("'-1+2");
  });
  it("leaves numbers and empties alone", () => {
    expect(csvCell(12.5)).toBe("12.5");
    expect(csvCell(null)).toBe("");
  });
});

describe("parseLedgerFilters", () => {
  it("keeps only valid values", () => {
    const f = parseLedgerFilters({
      event: "DAILY_PROFIT",
      bucket: "NOPE",
      direction: "DEBIT",
      from: "2026-12-01",
      to: "yesterday",
      user: "not-a-uuid",
      page: "-3",
    });
    expect(f).toMatchObject({
      event: "DAILY_PROFIT",
      bucket: "",
      direction: "DEBIT",
      from: "2026-12-01",
      to: "",
      user: "",
      page: 1,
    });
    expect(filterQuery(f)).toBe("event=DAILY_PROFIT&direction=DEBIT&from=2026-12-01");
  });
});
