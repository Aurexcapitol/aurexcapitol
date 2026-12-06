import { beforeEach, describe, expect, it, vi } from "vitest";

const insert = vi.fn(async (row: unknown) => ({ error: null, row }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({ from: () => ({ insert }) }),
}));

const { fingerprint, reportServerError } = await import("./error-tracking");

describe("fingerprint", () => {
  it("groups the same bug across ids and numbers", () => {
    const a = fingerprint(
      "Investment 8f0c2a1e-1111-2222-3333-444455556666 has 12 rows",
      "app:render:/x",
    );
    const b = fingerprint(
      "Investment 00000000-aaaa-bbbb-cccc-ddddeeeeffff has 7 rows",
      "app:render:/x",
    );
    expect(a).toBe(b);
    expect(fingerprint("other", "app:render:/x")).not.toBe(a);
    expect(fingerprint("Investment x", "app:route:/y")).not.toBe(
      fingerprint("Investment x", "app:render:/x"),
    );
  });
});

describe("reportServerError", () => {
  beforeEach(() => {
    insert.mockClear();
    process.env.SUPABASE_SERVICE_ROLE_KEY = "test";
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("raises one APP_ERROR alert per fingerprint, then stays quiet", async () => {
    const err = Object.assign(new Error("relation 42 missing"), { digest: "d1" });
    await reportServerError(err, {
      where: "app:render:/dashboard",
      path: "/dashboard",
      method: "GET",
    });
    await reportServerError(new Error("relation 43 missing"), { where: "app:render:/dashboard" });
    expect(insert).toHaveBeenCalledTimes(1);
    expect(insert.mock.calls[0]![0]).toMatchObject({
      kind: "APP_ERROR",
      payload: {
        where: "app:render:/dashboard",
        path: "/dashboard",
        error: "relation 42 missing",
        digest: "d1",
      },
    });
    await reportServerError(new Error("different failure"), { where: "app:render:/dashboard" });
    expect(insert).toHaveBeenCalledTimes(2);
  });

  it("always logs, as structured JSON with the stack", async () => {
    await reportServerError(new Error("boom"), { where: "app:route:/api/x" });
    const line = String(
      (console.error as unknown as { mock: { calls: unknown[][] } }).mock.calls.at(-1)?.[0],
    );
    expect(line).toContain("server.error");
    expect(line).toContain("boom");
  });
});
