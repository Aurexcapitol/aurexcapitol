#!/usr/bin/env node
// Uploads an env file to a GitHub Actions environment, which then becomes the
// source of the production .env (see .github/workflows/deploy.yml).
//
//   npm run env:push                       # .env.production -> environment "production"
//   npm run env:push -- --dry-run          # show what would change (names only)
//   npm run env:push -- --file .env.staging --env staging
//   npm run env:push -- --prune            # also delete names no longer in the file
//
// Public settings (NEXT_PUBLIC_* and a few plain config values) become
// environment *variables*; everything else becomes encrypted *secrets*.
// Empty values are skipped (GitHub does not store empty secrets).
// Requires the GitHub CLI, signed in (`gh auth login`) or with GH_TOKEN set.
// Values are passed to gh on stdin and never printed.

import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const opt = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};

const file = opt("--file", ".env.production");
const environment = opt("--env", "production");
const dryRun = flag("--dry-run");
const prune = flag("--prune");

// Not secret: shipped to browsers or harmless to show in logs.
const PLAIN = new Set(["SMTP_HOST", "SMTP_PORT", "SMTP_FROM", "ROOT_ADMIN_NAME", "LOG_FORMAT"]);
const isPlain = (k) => k.startsWith("NEXT_PUBLIC_") || PLAIN.has(k);

function fail(msg) {
  console.error(`env:push: ${msg}`);
  process.exit(1);
}

function parseEnv(text) {
  const out = new Map();
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const m = line.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!m) continue;
    let value = m[2];
    if (/^"(.*)"$/.test(value))
      value = value.slice(1, -1).replace(/\\n/g, "\n").replace(/\\"/g, '"');
    else if (/^'(.*)'$/.test(value)) value = value.slice(1, -1);
    else value = value.replace(/\s+#.*$/, "").trim();
    out.set(m[1], value);
  }
  return out;
}

function gh(argv, input) {
  const r = spawnSync("gh", argv, { input, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] });
  if (r.error) fail(`could not run gh (${r.error.message}). Install the GitHub CLI.`);
  return r;
}

function repoSlug() {
  const r = spawnSync("git", ["remote", "get-url", "origin"], { encoding: "utf8" });
  const m = (r.stdout || "").trim().match(/github\.com[:/]([^/]+\/[^/.]+?)(?:\.git)?$/);
  if (!m) fail("origin is not a GitHub repository.");
  return m[1];
}

let text;
try {
  text = readFileSync(file, "utf8");
} catch {
  fail(`${file} not found.`);
}
const entries = [...parseEnv(text)].filter(([, v]) => v !== "");
const skipped = [...parseEnv(text)].filter(([, v]) => v === "").map(([k]) => k);
const repo = repoSlug();

if (!dryRun) {
  const env = gh(["api", "-X", "PUT", `repos/${repo}/environments/${environment}`]);
  if (env.status !== 0) fail(`could not create environment "${environment}": ${env.stderr.trim()}`);
}

const list = (kind) => {
  const r = gh([kind, "list", "--env", environment, "--repo", repo, "--json", "name"]);
  return r.status === 0 ? JSON.parse(r.stdout || "[]").map((x) => x.name) : [];
};
const remoteSecrets = list("secret");
const remoteVars = list("variable");

let changed = 0;
for (const [key, value] of entries) {
  const kind = isPlain(key) ? "variable" : "secret";
  const exists = (kind === "secret" ? remoteSecrets : remoteVars).includes(key);
  console.log(
    `${dryRun ? "would set" : "set"} ${kind.padEnd(8)} ${key}${exists ? " (update)" : ""}`,
  );
  if (dryRun) continue;
  const r =
    kind === "secret"
      ? gh(["secret", "set", key, "--env", environment, "--repo", repo], value)
      : gh(["variable", "set", key, "--env", environment, "--repo", repo, "--body", value]);
  if (r.status !== 0) fail(`failed to set ${key}: ${r.stderr.trim()}`);
  changed++;

  // A name must not live in both lists, or the workflow would see two values.
  const other = kind === "secret" ? remoteVars : remoteSecrets;
  if (other.includes(key)) {
    gh([
      kind === "secret" ? "variable" : "secret",
      "delete",
      key,
      "--env",
      environment,
      "--repo",
      repo,
    ]);
  }
}

const local = new Set(entries.map(([k]) => k));
const stale = [
  ...remoteSecrets.map((k) => ["secret", k]),
  ...remoteVars.map((k) => ["variable", k]),
].filter(([, k]) => !local.has(k));
for (const [kind, key] of stale) {
  if (prune && !dryRun) {
    gh([kind, "delete", key, "--env", environment, "--repo", repo]);
    console.log(`deleted  ${kind.padEnd(8)} ${key}`);
  } else {
    console.log(`${prune ? "would delete" : "kept (not in file)"} ${kind} ${key}`);
  }
}

if (skipped.length) console.log(`skipped empty: ${skipped.join(", ")}`);
console.log(
  dryRun
    ? `dry run: nothing changed on ${repo} (${environment}).`
    : `done: ${changed} value(s) on ${repo}, environment "${environment}".`,
);
