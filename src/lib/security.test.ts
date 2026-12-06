import { describe, expect, it } from "vitest";
import { buildCsp, isCrossSiteWrite, isPrerenderedPage, makeNonce, scriptHash } from "./security";

const SB = "https://abc.supabase.co";

describe("buildCsp", () => {
  it("uses a nonce with strict-dynamic and no unsafe-inline scripts on dynamic pages", () => {
    const csp = buildCsp({ nonce: "N0nce", supabaseUrl: SB });
    const script = csp.split("; ").find((d) => d.startsWith("script-src"))!;
    expect(script).toBe("script-src 'self' 'nonce-N0nce' 'strict-dynamic'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("upgrade-insecure-requests");
    expect(buildCsp({ nonce: "n", https: false })).not.toContain("upgrade-insecure-requests");
  });

  it("allows our own inline scripts by hash next to the nonce only", () => {
    const withNonce = buildCsp({ nonce: "n", inlineHashes: ["sha256-abc"] });
    expect(withNonce).toContain("'nonce-n' 'sha256-abc' 'strict-dynamic'");
    expect(buildCsp({ inlineHashes: ["sha256-abc"] })).not.toContain("sha256-abc");
  });

  it("allows Supabase over https and wss only", () => {
    const csp = buildCsp({ nonce: "n", supabaseUrl: SB });
    expect(csp).toContain("connect-src 'self' https://abc.supabase.co wss://abc.supabase.co");
    expect(csp).toContain("img-src 'self' data: blob: https://abc.supabase.co");
    expect(csp).not.toContain("*");
  });

  it("falls back to inline scripts only for prerendered pages", () => {
    expect(buildCsp({ supabaseUrl: SB })).toContain("script-src 'self' 'unsafe-inline'");
  });

  it("adds unsafe-eval and drops the https upgrade only in development", () => {
    const dev = buildCsp({ nonce: "n", supabaseUrl: "http://127.0.0.1:54321", dev: true });
    expect(dev).toContain("'unsafe-eval'");
    expect(dev).toContain("ws://127.0.0.1:54321");
    expect(dev).not.toContain("upgrade-insecure-requests");
    expect(buildCsp({ nonce: "n" })).not.toContain("unsafe-eval");
  });

  it("ignores a malformed Supabase URL", () => {
    expect(buildCsp({ nonce: "n", supabaseUrl: "not a url" })).toContain("connect-src 'self';");
  });
});

describe("makeNonce", () => {
  it("is unique and base64", () => {
    const a = makeNonce();
    expect(a).toMatch(/^[A-Za-z0-9+/]{22}==$/);
    expect(makeNonce()).not.toBe(a);
  });
});

describe("isPrerenderedPage", () => {
  it.each([
    ["/", true],
    ["/legal/terms", true],
    ["/dashboard", false],
    ["/login", false],
    ["/legalese", false],
  ])("%s -> %s", (path, expected) => expect(isPrerenderedPage(path)).toBe(expected));
});

describe("isCrossSiteWrite", () => {
  const base = {
    host: "app.example.com",
    origin: "https://app.example.com",
    secFetchSite: "same-origin",
  };
  it("lets reads and same-origin writes through", () => {
    expect(
      isCrossSiteWrite({ ...base, method: "GET", origin: null, secFetchSite: "cross-site" }),
    ).toBe(false);
    expect(isCrossSiteWrite({ ...base, method: "POST" })).toBe(false);
  });
  it("blocks cross-site, same-site and origin-less writes", () => {
    expect(isCrossSiteWrite({ ...base, method: "POST", secFetchSite: "cross-site" })).toBe(true);
    expect(isCrossSiteWrite({ ...base, method: "POST", secFetchSite: "same-site" })).toBe(true);
    expect(isCrossSiteWrite({ ...base, method: "POST", origin: null, secFetchSite: null })).toBe(
      true,
    );
    expect(
      isCrossSiteWrite({
        ...base,
        method: "POST",
        origin: "https://evil.test",
        secFetchSite: null,
      }),
    ).toBe(true);
    expect(
      isCrossSiteWrite({ ...base, method: "DELETE", origin: "null", secFetchSite: null }),
    ).toBe(true);
  });
});

describe("scriptHash", () => {
  it("matches the CSP sha256 format", async () => {
    // printf 'alert(1)' | openssl dgst -sha256 -binary | base64
    expect(await scriptHash("alert(1)")).toBe(
      "sha256-bhHHL3z2vDgxUt0W3dWQOrprscmda2Y5pLsLg4GF+pI=",
    );
  });
});
