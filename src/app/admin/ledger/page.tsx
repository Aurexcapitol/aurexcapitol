import type { Metadata } from "next";
import { Download, X } from "lucide-react";
import Link from "next/link";
import {
  filterQuery,
  LEDGER_PAGE_SIZE,
  listLedger,
  parseLedgerFilters,
  type LedgerFilters,
} from "@/features/admin/ledger-data";
import { requireAdmin } from "@/features/auth/session";
import { BUCKET_LABEL, EVENT_LABEL } from "@/features/dashboard/ledger-labels";
import { PageHead } from "@/features/packages/page-head";
import { cn, formatUsd, shortHash } from "@/lib/utils";

export const metadata: Metadata = { title: "Ledger" };

const when = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  year: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  timeZone: "UTC",
});

const control =
  "border-rule-strong bg-paper text-ink focus:border-ink h-10 w-full border px-2.5 text-sm outline-none";

function pageHref(f: LedgerFilters, page: number) {
  const q = filterQuery(f, page > 1 ? { page: String(page) } : {});
  return q ? `/admin/ledger?${q}` : "/admin/ledger";
}

export default async function LedgerPage({ searchParams }: PageProps<"/admin/ledger">) {
  await requireAdmin("/admin/ledger");
  const f = parseLedgerFilters(await searchParams);
  const { rows, total, userLabel } = await listLedger(f);
  const pages = Math.max(1, Math.ceil(total / LEDGER_PAGE_SIZE));
  const filtered = !!filterQuery(f);
  const exportHref = `/admin/ledger/export${filtered ? `?${filterQuery(f)}` : ""}`;

  return (
    <>
      <PageHead
        index="04"
        label="Ledger"
        title="Ledger."
        lede="Every balance movement, append-only. Rows are never edited or deleted; corrections are new entries with a reason."
      />

      <form
        action="/admin/ledger"
        role="search"
        aria-label="Filter the ledger"
        className="border-ink mt-12 grid grid-cols-2 gap-3 border-t-2 pt-5 md:mt-16 md:grid-cols-4 xl:grid-cols-[2fr_1.4fr_1fr_1fr_1fr_1fr_auto]"
      >
        {f.user ? <input type="hidden" name="user" value={f.user} /> : null}
        <label className="col-span-2 flex flex-col gap-1 text-xs md:col-span-2 xl:col-span-1">
          <span className="text-ink-3">Investor</span>
          <input
            name="q"
            type="search"
            defaultValue={f.q}
            placeholder={userLabel ?? "Email or name"}
            disabled={!!f.user}
            className={control}
          />
        </label>
        <label className="col-span-2 flex flex-col gap-1 text-xs md:col-span-2 xl:col-span-1">
          <span className="text-ink-3">Event</span>
          <select name="event" defaultValue={f.event} className={control}>
            <option value="">All events</option>
            {Object.entries(EVENT_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs">
          <span className="text-ink-3">Balance</span>
          <select name="bucket" defaultValue={f.bucket} className={control}>
            <option value="">All</option>
            {Object.entries(BUCKET_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs">
          <span className="text-ink-3">Direction</span>
          <select name="direction" defaultValue={f.direction} className={control}>
            <option value="">Both</option>
            <option value="CREDIT">Credits</option>
            <option value="DEBIT">Debits</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs">
          <span className="text-ink-3">From (UTC)</span>
          <input name="from" type="date" defaultValue={f.from} className={control} />
        </label>
        <label className="flex flex-col gap-1 text-xs">
          <span className="text-ink-3">To (UTC)</span>
          <input name="to" type="date" defaultValue={f.to} className={control} />
        </label>
        <div className="col-span-2 flex items-end gap-2 md:col-span-4 xl:col-span-1">
          <button type="submit" className="l-btn l-btn--primary h-10">
            Filter
          </button>
          {filtered ? (
            <Link href="/admin/ledger" className="l-btn l-btn--quiet h-10 px-2">
              Clear
            </Link>
          ) : null}
        </div>
      </form>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <p className="text-ink-3 text-sm" aria-live="polite">
          {total.toLocaleString("en-US")} entr{total === 1 ? "y" : "ies"}
          {f.user && userLabel ? (
            <>
              {" "}
              for{" "}
              <Link
                href={`/admin/users/${f.user}`}
                className="text-ink underline decoration-1 underline-offset-4"
              >
                {userLabel}
              </Link>
              <Link
                href={pageHref({ ...f, user: "" }, 1)}
                aria-label="Show every investor"
                className="text-ink-3 hover:text-ink ml-1 inline-flex align-middle"
              >
                <X aria-hidden className="size-4" />
              </Link>
            </>
          ) : null}
          {pages > 1 ? ` · page ${f.page} of ${pages}` : ""}
        </p>
        {total ? (
          <a href={exportHref} className="l-btn l-btn--secondary" download>
            <Download aria-hidden className="size-4" />
            Export CSV
          </a>
        ) : null}
      </div>

      {rows.length ? (
        <ul className="border-ink mt-3 border-t md:hidden">
          {rows.map((r) => (
            <li key={r.id} className="border-rule border-b py-3">
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-ink text-sm">{EVENT_LABEL[r.event]}</span>
                <span
                  className={cn(
                    "shrink-0 text-sm tabular-nums",
                    r.direction === "CREDIT" ? "text-signal" : "text-ink",
                  )}
                >
                  {r.direction === "CREDIT" ? "+" : "−"}
                  {formatUsd(r.amount)}
                </span>
              </div>
              <div className="text-ink-3 mt-1 flex items-baseline justify-between gap-3 text-xs">
                <Link
                  href={pageHref({ ...f, q: "", user: r.userId, page: 1 }, 1)}
                  className="text-ink-2 min-w-0 truncate"
                >
                  {r.investor}
                </Link>
                <span className="shrink-0 tabular-nums">
                  {BUCKET_LABEL[r.bucket]}
                  {r.balanceAfter === null ? "" : ` → ${formatUsd(r.balanceAfter)}`}
                </span>
              </div>
              <p className="text-ink-3 mt-1 text-xs tabular-nums">
                #{r.seq} · {when.format(new Date(r.createdAt))}
                {r.note ? ` · ${r.note}` : ""}
                {r.by ? ` · by ${r.by}` : ""}
              </p>
            </li>
          ))}
        </ul>
      ) : null}

      {rows.length ? (
        <div className="mt-3 hidden overflow-x-auto md:block">
          <table className="w-full min-w-[1000px] text-sm">
            <thead className="text-ink-3 text-left text-xs">
              <tr className="border-ink border-b">
                <th className="py-2 pr-4 font-normal">#</th>
                <th className="py-2 pr-4 font-normal">Time (UTC)</th>
                <th className="py-2 pr-4 font-normal">Investor</th>
                <th className="py-2 pr-4 font-normal">Event</th>
                <th className="py-2 pr-4 font-normal">Balance</th>
                <th className="py-2 pr-4 text-right font-normal">Amount</th>
                <th className="py-2 pr-4 text-right font-normal">After</th>
                <th className="py-2 font-normal">Note</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-rule border-b align-top">
                  <td className="text-ink-3 py-2.5 pr-4 text-xs tabular-nums">{r.seq}</td>
                  <td className="text-ink-2 py-2.5 pr-4 whitespace-nowrap tabular-nums">
                    {when.format(new Date(r.createdAt))}
                  </td>
                  <td className="py-2.5 pr-4">
                    <Link
                      href={pageHref({ ...f, q: "", user: r.userId, page: 1 }, 1)}
                      className="text-ink hover:underline"
                      title={`Only ${r.email}`}
                    >
                      {r.investor}
                    </Link>
                  </td>
                  <td className="text-ink py-2.5 pr-4">{EVENT_LABEL[r.event]}</td>
                  <td className="text-ink-2 py-2.5 pr-4">{BUCKET_LABEL[r.bucket]}</td>
                  <td
                    className={cn(
                      "py-2.5 pr-4 text-right whitespace-nowrap tabular-nums",
                      r.direction === "CREDIT" ? "text-signal" : "text-ink",
                    )}
                  >
                    {r.direction === "CREDIT" ? "+" : "−"}
                    {formatUsd(r.amount)}
                  </td>
                  <td className="text-ink-2 py-2.5 pr-4 text-right tabular-nums">
                    {r.balanceAfter === null ? "—" : formatUsd(r.balanceAfter)}
                  </td>
                  <td className="text-ink-3 max-w-[28ch] py-2.5 text-xs">
                    {r.note}
                    {r.by ? <span className="block">by {r.by}</span> : null}
                    {r.referenceId ? (
                      <span className="block font-mono" title={r.referenceId}>
                        ref {shortHash(r.referenceId, 4, 4)}
                      </span>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {!rows.length ? (
        <p className="text-ink-3 mt-6 text-sm">No entries match these filters.</p>
      ) : null}

      {pages > 1 ? (
        <nav aria-label="Pages" className="mt-6 flex items-center justify-between text-sm">
          {f.page > 1 ? (
            <Link href={pageHref(f, f.page - 1)} className="l-btn l-btn--quiet">
              ← Newer
            </Link>
          ) : (
            <span />
          )}
          <span className="text-ink-3">
            Page {f.page} of {pages}
          </span>
          {f.page < pages ? (
            <Link href={pageHref(f, f.page + 1)} className="l-btn l-btn--quiet">
              Older →
            </Link>
          ) : (
            <span />
          )}
        </nav>
      ) : null}
    </>
  );
}
