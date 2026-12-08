import type { Metadata } from "next";
import { Search } from "lucide-react";
import Link from "next/link";
import { flagText } from "@/features/admin/flags";
import { listUsers, PAGE_SIZE, USER_FILTERS, type UserFilter } from "@/features/admin/users-data";
import { requireAdmin } from "@/features/auth/session";
import { PageHead } from "@/features/packages/page-head";
import { cn, formatDate, formatUsd } from "@/lib/utils";

export const metadata: Metadata = { title: "Users" };

const FILTER_LABEL: Record<UserFilter, string> = {
  ALL: "All",
  INVESTING: "Investing",
  NO_INVESTMENT: "Not invested",
  KYC_PENDING: "KYC to review",
  FLAGGED: "Flagged",
  ADMINS: "Admins",
};

const KYC_LABEL: Record<string, string> = {
  APPROVED: "Verified",
  PENDING: "In review",
  REJECTED: "Rejected",
  NOT_SUBMITTED: "—",
};

const INV_LABEL: Record<string, string> = {
  ACTIVE: "Active",
  EXIT_PENDING: "Exiting",
  CLOSED: "Closed",
};

function href(q: string, filter: UserFilter, page = 1) {
  const sp = new URLSearchParams();
  if (q) sp.set("q", q);
  if (filter !== "ALL") sp.set("filter", filter);
  if (page > 1) sp.set("page", String(page));
  const s = sp.toString();
  return s ? `/admin/users?${s}` : "/admin/users";
}

export default async function UsersPage({ searchParams }: PageProps<"/admin/users">) {
  await requireAdmin("/admin/users");
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.slice(0, 100) : "";
  const filter = (USER_FILTERS as readonly string[]).includes(String(sp.filter))
    ? (sp.filter as UserFilter)
    : "ALL";
  const page = Math.max(1, Number.parseInt(String(sp.page ?? "1"), 10) || 1);
  const { rows, total } = await listUsers({ q, filter, page });
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <>
      <PageHead
        index="02"
        label="Users"
        title="Investors."
        lede="Search by email, name or referral code. Flags mark accounts that share a sign-up IP or payout wallet, usually a sign of self-referral."
      />

      <div className="border-ink mt-12 flex flex-col gap-4 border-t-2 pt-5 md:mt-16 lg:flex-row lg:items-center lg:justify-between">
        <form action="/admin/users" role="search" className="flex w-full max-w-md gap-2">
          {filter !== "ALL" ? <input type="hidden" name="filter" value={filter} /> : null}
          <label htmlFor="user-search" className="sr-only">
            Search investors
          </label>
          <div className="relative flex-1">
            <Search
              aria-hidden
              className="text-ink-3 pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
            />
            <input
              id="user-search"
              name="q"
              type="search"
              defaultValue={q}
              placeholder="Email, name or referral code"
              className="text-ink placeholder:text-ink-3 h-11 w-full rounded-full border border-(--a-tint-border) bg-(--a-glass-strong) pr-4 pl-10 text-sm outline-none focus:border-[#7c3aed] focus:shadow-[0_0_0_3px_rgb(124_58_237/0.18)]"
            />
          </div>
          <button type="submit" className="l-btn l-btn--primary">
            Search
          </button>
        </form>

        <nav aria-label="Filter investors" className="-mx-4 overflow-x-auto px-4 lg:mx-0 lg:px-0">
          <ul className="flex min-w-max gap-1">
            {USER_FILTERS.map((f) => (
              <li key={f}>
                <Link
                  href={href(q, f)}
                  aria-current={f === filter ? "page" : undefined}
                  className={cn(
                    "flex min-h-9 items-center rounded-full border px-3.5 text-sm",
                    f === filter
                      ? "border-transparent bg-(image:--a-grad) font-medium text-white shadow-[0_4px_14px_rgb(124_58_237/0.28)]"
                      : "text-ink-2 hover:text-ink border-(--a-tint-border) bg-(--a-glass) hover:border-[#7c3aed]",
                  )}
                >
                  {FILTER_LABEL[f]}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>

      <p className="text-ink-3 mt-6 text-sm" aria-live="polite">
        {total === 0
          ? q
            ? `No investors match “${q}”.`
            : "No investors in this view."
          : `${total} investor${total === 1 ? "" : "s"}${q ? ` matching “${q}”` : ""}`}
      </p>

      {rows.length ? (
        <ul className="border-ink mt-3 border-t md:hidden">
          {rows.map((r) => (
            <li key={r.id} className="border-rule border-b">
              <Link href={`/admin/users/${r.id}`} className="flex flex-col gap-1 py-4">
                <span className="flex items-baseline justify-between gap-3">
                  <span className="text-ink min-w-0 truncate text-sm font-medium">
                    {r.name || r.email}
                    {r.role === "ADMIN" ? (
                      <span className="text-caution ml-2 text-xs">Admin</span>
                    ) : null}
                  </span>
                  <span className="text-ink shrink-0 text-sm tabular-nums">
                    {r.investment ? formatUsd(r.principal) : "—"}
                  </span>
                </span>
                {r.name ? <span className="text-ink-3 truncate text-xs">{r.email}</span> : null}
                <span className="text-ink-2 text-xs">
                  {r.investment ? `${INV_LABEL[r.investment]} · ${r.packageName}` : "No investment"}
                  {r.kyc !== "NOT_SUBMITTED" ? ` · KYC ${KYC_LABEL[r.kyc].toLowerCase()}` : ""}
                </span>
                {r.flags.length ? (
                  <span className="text-critical inline-flex items-center gap-2 text-xs">
                    <span aria-hidden className="bg-critical size-2 shrink-0" />
                    {r.flags.map(flagText).join(" · ")}
                  </span>
                ) : null}
              </Link>
            </li>
          ))}
        </ul>
      ) : null}

      {rows.length ? (
        <div className="mt-3 hidden overflow-x-auto md:block">
          <table className="w-full min-w-[880px] text-sm">
            <thead className="text-ink-3 text-left text-xs">
              <tr className="border-ink border-b">
                <th className="py-2 pr-4 font-normal">Investor</th>
                <th className="py-2 pr-4 font-normal">Investment</th>
                <th className="py-2 pr-4 text-right font-normal">Principal</th>
                <th className="py-2 pr-4 text-right font-normal">Withdrawable</th>
                <th className="py-2 pr-4 font-normal">KYC</th>
                <th className="py-2 pr-4 font-normal">Flags</th>
                <th className="py-2 text-right font-normal">Joined</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr
                  key={r.id}
                  className="border-rule relative border-b hover:bg-[color-mix(in_srgb,var(--l-ink)_4%,transparent)]"
                >
                  <td className="py-3 pr-4">
                    <Link
                      href={`/admin/users/${r.id}`}
                      className="text-ink font-medium after:absolute after:inset-0"
                    >
                      {r.name || r.email}
                    </Link>
                    {r.role === "ADMIN" ? (
                      <span className="text-caution ml-2 text-xs font-medium">Admin</span>
                    ) : null}
                    <span className="text-ink-3 block text-xs">
                      {r.name ? r.email : null}
                      {r.referrerEmail ? `${r.name ? " · " : ""}via ${r.referrerEmail}` : null}
                    </span>
                  </td>
                  <td className="text-ink-2 py-3 pr-4">
                    {r.investment ? (
                      <>
                        {INV_LABEL[r.investment]}
                        <span className="text-ink-3"> · {r.packageName}</span>
                      </>
                    ) : (
                      <span className="text-ink-3">None</span>
                    )}
                  </td>
                  <td className="text-ink py-3 pr-4 text-right tabular-nums">
                    {r.investment ? formatUsd(r.principal) : "—"}
                  </td>
                  <td className="text-ink py-3 pr-4 text-right tabular-nums">
                    {r.investment ? formatUsd(r.withdrawable) : "—"}
                  </td>
                  <td
                    className={cn("py-3 pr-4", r.kyc === "PENDING" ? "text-caution" : "text-ink-2")}
                  >
                    {KYC_LABEL[r.kyc]}
                  </td>
                  <td className="py-3 pr-4">
                    {r.flags.length ? (
                      <span className="text-critical inline-flex items-center gap-2 text-xs">
                        <span aria-hidden className="bg-critical size-2 shrink-0" />
                        {flagText(r.flags[0])}
                        {r.flags.length > 1 ? ` +${r.flags.length - 1}` : ""}
                      </span>
                    ) : (
                      <span className="text-ink-3">—</span>
                    )}
                  </td>
                  <td className="text-ink-3 py-3 text-right tabular-nums">
                    {formatDate(r.joinedAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {pages > 1 ? (
        <nav aria-label="Pages" className="mt-6 flex items-center justify-between text-sm">
          {page > 1 ? (
            <Link href={href(q, filter, page - 1)} className="l-btn l-btn--quiet">
              ← Previous
            </Link>
          ) : (
            <span />
          )}
          <span className="text-ink-3">
            Page {page} of {pages}
          </span>
          {page < pages ? (
            <Link href={href(q, filter, page + 1)} className="l-btn l-btn--quiet">
              Next →
            </Link>
          ) : (
            <span />
          )}
        </nav>
      ) : null}
    </>
  );
}
