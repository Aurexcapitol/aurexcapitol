// Round trip: values -> write-env.mjs -> Next's own env loader -> same values.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const WRITE = join(process.cwd(), "scripts", "write-env.mjs");

/** Loads a directory's .env files with @next/env in a fresh process (no cache). */
function nextLoad(dir) {
  const code =
    "const {loadEnvConfig}=require('@next/env');" +
    "const r=loadEnvConfig(process.argv[1],false,{info(){},error(){}});" +
    "process.stdout.write(JSON.stringify(r.combinedEnv));";
  return JSON.parse(
    execFileSync(process.execPath, ["-e", code, dir], { encoding: "utf8", env: {} }),
  );
}

function write(dir, secrets, vars = {}, extra = []) {
  return execFileSync(process.execPath, [WRITE, join(dir, ".env.production"), ...extra], {
    env: { ...process.env, ENV_SECRETS: JSON.stringify(secrets), ENV_VARS: JSON.stringify(vars) },
    encoding: "utf8",
    stdio: "pipe",
  });
}

describe("write-env.mjs", () => {
  it("values survive Next's env loader unchanged", () => {
    const secrets = {
      PLAIN: "abc123",
      DOLLARS: "p$ss $HOME ${X} end$",
      QUOTES: `say "hi" #not-a-comment 'x'`,
      BACKSLASH: String.raw`C:\path\new`,
      MULTI: "line1\nline2",
      SPACES: "  padded  ",
      HASH: "a #b",
      QUOTE_DOLLAR: `pa"ss$word`,
      SLASH_DOLLAR: String.raw`x\$y \n`,
    };
    const dir = mkdtempSync(join(tmpdir(), "envtest-"));
    try {
      write(dir, secrets, { NEXT_PUBLIC_SUPABASE_URL: "https://x.supabase.co" });
      const env = nextLoad(dir);
      for (const [k, v] of Object.entries(secrets)) expect(env[k], k).toBe(v);
      expect(env.NEXT_PUBLIC_SUPABASE_URL).toBe("https://x.supabase.co");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("leaves out workflow-only and empty keys, and prints names only", () => {
    const dir = mkdtempSync(join(tmpdir(), "envtest-"));
    try {
      const out = write(dir, {
        DEPLOY_SSH_KEY: "k",
        github_token: "t",
        EMPTY: "",
        KEEP: "s3cr3t-value",
      });
      const text = readFileSync(join(dir, ".env.production"), "utf8");
      expect(text).not.toMatch(/DEPLOY_SSH_KEY|github_token|EMPTY/);
      expect(text).toContain("KEEP=");
      expect(out).toContain("KEEP");
      expect(out).not.toContain("s3cr3t-value");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("fails when a required setting is missing", () => {
    const dir = mkdtempSync(join(tmpdir(), "envtest-"));
    try {
      expect(() => write(dir, {}, {}, ["--require", "SUPABASE_SECRET_KEY"])).toThrow();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
