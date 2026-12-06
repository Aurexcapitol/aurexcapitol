// Structured logging (B11). Production: one JSON object per line on stdout /
// stderr, ready for PM2 logs, journald or any log shipper. Development: short,
// readable lines. Secrets are redacted by key name before anything is written.

type Level = "debug" | "info" | "warn" | "error";
type Fields = Record<string, unknown>;

const SECRET_KEY =
  /pass(word)?|secret|token|authorization|cookie|api[-_]?key|service[-_]?role|totp|otp|code_verifier/i;

export function redact(value: unknown, depth = 0): unknown {
  if (depth > 4 || value === null || typeof value !== "object") return value;
  if (value instanceof Error) return serializeError(value);
  if (Array.isArray(value)) return value.slice(0, 50).map((v) => redact(v, depth + 1));
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value)) {
    out[k] = SECRET_KEY.test(k) ? "[redacted]" : redact(v, depth + 1);
  }
  return out;
}

export function serializeError(e: unknown) {
  if (e instanceof Error) {
    const digest = (e as Error & { digest?: unknown }).digest;
    return {
      name: e.name,
      message: e.message,
      ...(typeof digest === "string" ? { digest } : {}),
      stack: e.stack?.split("\n").slice(0, 8).join("\n"),
    };
  }
  return { message: String(e) };
}

function write(level: Level, event: string, fields: Fields = {}) {
  const json = process.env.NODE_ENV === "production" || process.env.LOG_FORMAT === "json";
  const safe = redact(fields) as Fields;
  const sink = level === "error" || level === "warn" ? console.error : console.log;
  if (json) {
    sink(JSON.stringify({ ts: new Date().toISOString(), level, event, ...safe }));
    return;
  }
  if (level === "debug" && !process.env.LOG_DEBUG) return;
  const extra = Object.keys(safe).length ? ` ${JSON.stringify(safe)}` : "";
  sink(`${level.toUpperCase().padEnd(5)} [${event}]${extra}`);
}

export const log = {
  debug: (event: string, fields?: Fields) => write("debug", event, fields),
  info: (event: string, fields?: Fields) => write("info", event, fields),
  warn: (event: string, fields?: Fields) => write("warn", event, fields),
  error: (event: string, fields?: Fields) => write("error", event, fields),
};
