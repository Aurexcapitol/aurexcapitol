import { describe, expect, it } from "vitest";
import { redact, serializeError } from "./log";

describe("redact", () => {
  it("hides secrets by key name, at any depth", () => {
    expect(
      redact({
        user: "a",
        password: "p",
        nested: { access_token: "t", Authorization: "Bearer x", list: [{ apiKey: "k" }] },
        totp_code: "123456",
      }),
    ).toEqual({
      user: "a",
      password: "[redacted]",
      nested: {
        access_token: "[redacted]",
        Authorization: "[redacted]",
        list: [{ apiKey: "[redacted]" }],
      },
      totp_code: "[redacted]",
    });
  });

  it("serializes errors and keeps the digest", () => {
    const e = Object.assign(new Error("boom"), { digest: "123" });
    expect(serializeError(e)).toMatchObject({ name: "Error", message: "boom", digest: "123" });
    expect(serializeError("plain")).toEqual({ message: "plain" });
  });
});
