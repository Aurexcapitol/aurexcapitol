import type { NextRequest } from "next/server";
import { exportLedger, parseLedgerFilters, toCsv } from "@/features/admin/ledger-data";
import { requireAdmin } from "@/features/auth/session";

export const dynamic = "force-dynamic";

/** CSV of the ledger with the page's filters applied, oldest first (spec 2.4). */
export async function GET(req: NextRequest) {
  await requireAdmin("/admin/ledger");
  const f = parseLedgerFilters(Object.fromEntries(req.nextUrl.searchParams));
  const { rows, capped } = await exportLedger(f);
  const stamp = new Date().toISOString().slice(0, 19).replace(/[-:]/g, "").replace("T", "-");
  return new Response("﻿" + toCsv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="aurex-ledger-${stamp}.csv"`,
      "Cache-Control": "no-store",
      "X-Ledger-Rows": String(rows.length),
      ...(capped ? { "X-Ledger-Truncated": "true" } : {}),
    },
  });
}
