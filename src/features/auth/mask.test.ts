import { describe, expect, it } from "vitest";
import { maskEmail } from "./mask";

describe("maskEmail", () => {
  it("keeps the first letter, last two and the domain", () => {
    expect(maskEmail("aurexcapital02@gmail.com")).toBe("a•••••••••••02@gmail.com");
    expect(maskEmail("bob@x.io")).toBe("b••@x.io");
    expect(maskEmail("nope")).toBe("•••");
  });
});
