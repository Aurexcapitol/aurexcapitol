import type { Metadata } from "next";
import { ArrowLeft, ExternalLink } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { flagText } from "@/features/admin/flags";
import { CopyText } from "@/features/admin/queue-items";
import { AdjustBalance, TierAccess } from "@/features/admin/user-tools";
import { getUserDetail, type UserDetail } from "@/features/admin/users-data";
import { requireAdmin } from "@/features/auth/session";
import { BUCKET_LABEL, EVENT_LABEL } from "@/features/dashboard/ledger-labels";
import { PageHead } from "@/features/packages/page-head";
import { SectionHead, StatusMark, type Tone } from "@/features/settings/parts";
import { countryName } from "@/features/settings/countries";
import { cn, formatDate, formatUsd, shortHash } from "@/lib/utils";

export const metadata: Metadata = { title: "Investor" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const when = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  year: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
});

const KYC: Record<string, { tone: Tone; label: string }> = {
  APPROVED: { tone: "ok", label: "Verified" },
  PENDING: { tone: "wait", label: "In review" },
  REJECTED: { tone: "bad", label: "Rejected" },
  NOT_SUBMITTED: { tone: "plain", label: "Not submitted" },
};

const STATUS_TONE: Record<string, Tone> = {
  PENDING: "wait",
  APPROVED: "ok",
  PAID: "ok",
  REJECTED: "bad",
};

const th = "py-2 pr-4 font-normal";
const td = "py-3 pr-4 align-top";

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-ink-3 t-index">{label}</dt>
      <dd className="text-ink mt-1 text-sm break-words">{children}</dd>
    </div>
  );
}

function Table({
  head,
  children,
  empty,
  min = 640,
}: {
  head: ReactNode;
  children: ReactNode;
  empty: boolean;
  min?: number;
}) {
  if (empty) return <p className="text-ink-3 mt-5 text-sm">None yet.</p>;
  return (
    <div className="mt-3 overflow-x-auto">
      <table className="w-full text-sm" style={{ minWidth: min }}>
        <thead className="text-ink-3 text-left text-xs">
          <tr className="border-rule border-b">{head}</tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

function Balances({ d }: { d: UserDetail }) {
  const i = d.investment;
  const figures = [
    {
      label: "Principal",
      value: i?.principal ?? 0,
      note: i ? `${i.packageName} · ${i.targetPct}% per ${i.cycleDays}-day cycle` : "No investment",
    },
    {
      label: "Cycle profit",
      value: i?.accrued ?? 0,
      note: i ? `Day ${i.activeDays} of ${i.cycleDays} · cycle ${i.cycleNumber}` : "—",
    },
    { label: "Withdrawable", value: i?.withdrawable ?? 0, note: "Available to request now" },
    {
      label: "Pending referral",
      value: i?.pendingReferral ?? 0,
      note: `${d.referrals.length} direct referral${d.referrals.length === 1 ? "" : "s"}`,
    },
  ];
  return (
    <dl className="border-ink mt-12 grid grid-cols-1 border-t-2 sm:grid-cols-2 md:mt-16 xl:grid-cols-4">
      {figures.map((f, n) => (
        <div
          key={f.label}
          className={cn(
            "border-rule border-b py-5 xl:border-b-0 xl:pb-0",
            n % 2 === 1 && "sm:border-l sm:pl-6",
            n > 0 && "xl:border-l xl:pl-6",
          )}
        >
          <dt className="text-ink-3 text-xs">{f.label}</dt>
          <dd className="mt-3">
            <span
              className={cn(
                "block text-[1.75rem] leading-none font-medium tracking-[-0.035em] tabular-nums md:text-[2.25rem]",
                i ? "text-ink" : "text-ink-3",
              )}
            >
              {formatUsd(f.value)}
            </span>
            <span className="text-ink-3 mt-2 block text-xs leading-snug">{f.note}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}

export default async function UserPage({ params }: PageProps<"/admin/users/[userId]">) {
  const { userId } = await params;
  await requireAdmin(`/admin/users/${userId}`);
  if (!UUID.test(userId)) notFound();
  const d = await getUserDetail(userId);
  if (!d) notFound();
  const p = d.profile;
  const i = d.investment;
  const kyc = KYC[p.kyc];
  const walletHeld = p.walletUnlockedAt && new Date(p.walletUnlockedAt).getTime() > d.now;
  const latestKyc = d.kyc[0];

  return (
    <>
      <PageHead
        index="02"
        label="Users"
        title={p.name || p.email}
        lede={
          <>
            {p.email}
            {p.role === "ADMIN" ? <span className="text-caution"> · Admin</span> : null}
            {i
              ? ` · ${i.status === "EXIT_PENDING" ? "Exiting" : i.status === "ACTIVE" ? "Active" : "Closed"} on ${i.packageName}`
              : " · No investment"}
          </>
        }
        back={
          <Link
            href="/admin/users"
            className="text-ink-2 hover:text-ink inline-flex items-center gap-2 text-sm tracking-normal normal-case"
          >
            <ArrowLeft aria-hidden className="size-4" />
            All investors
          </Link>
        }
      />

      {d.flags.length ? (
        <div
          role="status"
          className="border-rule mt-10 border border-l-2 border-l-[var(--l-critical)] px-4 py-3"
        >
          <p className="text-ink text-sm font-medium">
            Review: possible self-referral or shared account
          </p>
          <ul className="text-ink-2 mt-1 text-sm leading-relaxed">
            {d.flags.map((f) => (
              <li key={`${f.flag}-${f.otherId}`}>
                {flagText(`${f.flag}:${f.relation}`)}:{" "}
                <Link
                  href={`/admin/users/${f.otherId}`}
                  className="text-ink underline decoration-1 underline-offset-4"
                >
                  {f.otherEmail}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <Balances d={d} />

      <div className="mt-16 grid grid-cols-4 gap-x-4 md:mt-20 md:grid-cols-12 md:gap-x-6">
        <section aria-labelledby="acct-title" className="col-span-4 md:col-span-7">
          <SectionHead
            index="A"
            id="acct-title"
            title="Account"
            aside={<StatusMark tone={kyc.tone}>KYC {kyc.label.toLowerCase()}</StatusMark>}
          />
          <dl className="mt-5 grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2">
            <Fact label="Joined">{when.format(new Date(p.joinedAt))} UTC</Fact>
            <Fact label="Sign-up IP">
              {p.registrationIp ?? <span className="text-ink-3">Not recorded</span>}
            </Fact>
            <Fact label="Referral code">
              <span className="font-mono">{p.referralCode}</span>
            </Fact>
            <Fact label="Referred by">
              {d.referrer ? (
                <Link
                  href={`/admin/users/${d.referrer.id}`}
                  className="underline decoration-1 underline-offset-4"
                >
                  {d.referrer.name || d.referrer.email}
                </Link>
              ) : (
                <span className="text-ink-3">Nobody</span>
              )}
            </Fact>
            <Fact label="Payout wallet">
              {p.wallet ? (
                <span className="flex items-start gap-2">
                  <span>
                    {p.wallet.coin} · {p.wallet.network}
                    <span className="block font-mono text-[13px] break-all">
                      {p.wallet.address}
                    </span>
                    {walletHeld ? (
                      <span className="text-caution block text-xs">
                        Security hold until {when.format(new Date(p.walletUnlockedAt!))} UTC
                      </span>
                    ) : null}
                  </span>
                  <CopyText value={p.wallet.address} label="wallet address" />
                </span>
              ) : (
                <span className="text-ink-3">Not set</span>
              )}
            </Fact>
            <Fact label="Two-factor">
              {p.totp ? "On" : <span className="text-ink-3">Off</span>}
            </Fact>
            {i ? (
              <>
                <Fact label="Cycle started">{when.format(new Date(i.activatedAt))} UTC</Fact>
                <Fact label="Exit notice">
                  {i.exitUnlocksAt
                    ? `Unlocks ${when.format(new Date(i.exitUnlocksAt))} UTC`
                    : `${i.noticeDays} days`}
                </Fact>
              </>
            ) : null}
            {p.kycReason ? <Fact label="Last KYC rejection">{p.kycReason}</Fact> : null}
          </dl>
        </section>

        <section
          aria-labelledby="tools-title"
          className="col-span-4 mt-16 md:col-span-4 md:col-start-9 md:mt-0"
        >
          <SectionHead index="B" id="tools-title" title="Admin tools" />
          <div className="mt-5 flex flex-col gap-6">
            <div>
              <p className="text-ink-2 mb-3 text-sm leading-relaxed">
                Corrections go on the ledger as a credit or debit with your reason. Balances never
                change silently.
              </p>
              {i ? (
                <AdjustBalance
                  userId={p.id}
                  investor={p.name || p.email}
                  balances={{
                    PRINCIPAL: i.principal,
                    ACCRUED_PROFIT: i.accrued,
                    WITHDRAWABLE: i.withdrawable,
                    PENDING_REFERRAL: i.pendingReferral,
                  }}
                />
              ) : (
                <p className="text-ink-3 text-sm">
                  Available once the investor has an approved deposit.
                </p>
              )}
            </div>
            <div>
              <p className="text-ink text-sm font-medium">Invite-only tiers</p>
              <div className="mt-2">
                <TierAccess userId={p.id} tiers={d.hiddenTiers} />
              </div>
            </div>
          </div>
        </section>
      </div>

      <section aria-labelledby="dep-title" className="mt-16 md:mt-20">
        <SectionHead index="C" id="dep-title" title="Deposits" />
        <Table
          empty={!d.deposits.length}
          head={
            <>
              <th className={th}>Submitted</th>
              <th className={th}>Type</th>
              <th className={cn(th, "text-right")}>Claimed</th>
              <th className={cn(th, "text-right")}>Credited</th>
              <th className={th}>Sent as</th>
              <th className={th}>TXID</th>
              <th className="py-2 font-normal">Status</th>
            </>
          }
        >
          {d.deposits.map((x) => (
            <tr key={x.id} className="border-rule border-b">
              <td className={cn(td, "text-ink-2 tabular-nums")}>
                {when.format(new Date(x.createdAt))}
              </td>
              <td className={cn(td, "text-ink")}>
                {x.type === "INITIAL" ? "Initial" : "Top-up"}
                <span className="text-ink-3 block text-xs">{x.packageName}</span>
              </td>
              <td className={cn(td, "text-ink-2 text-right tabular-nums")}>
                {formatUsd(x.claimed)}
              </td>
              <td className={cn(td, "text-ink text-right tabular-nums")}>
                {x.confirmed === null ? "—" : formatUsd(x.confirmed)}
              </td>
              <td className={cn(td, "text-ink-2")}>
                {x.coin} · {x.network}
              </td>
              <td className={cn(td, "text-ink-2 font-mono text-xs")} title={x.txid}>
                {shortHash(x.txid, 8, 6)}
              </td>
              <td className="py-3 align-top">
                <StatusMark tone={STATUS_TONE[x.status]}>{x.status.toLowerCase()}</StatusMark>
                {x.reason ? <span className="text-ink-3 block text-xs">{x.reason}</span> : null}
              </td>
            </tr>
          ))}
        </Table>
      </section>

      <section aria-labelledby="wd-title" className="mt-16">
        <SectionHead index="D" id="wd-title" title="Payouts" />
        <Table
          empty={!d.withdrawals.length}
          head={
            <>
              <th className={th}>Requested</th>
              <th className={th}>Type</th>
              <th className={cn(th, "text-right")}>Gross</th>
              <th className={cn(th, "text-right")}>Sent</th>
              <th className={th}>Rail</th>
              <th className={th}>Outgoing TXID</th>
              <th className="py-2 font-normal">Status</th>
            </>
          }
        >
          {d.withdrawals.map((x) => (
            <tr key={x.id} className="border-rule border-b">
              <td className={cn(td, "text-ink-2 tabular-nums")}>
                {when.format(new Date(x.requestedAt))}
              </td>
              <td className={cn(td, "text-ink")}>
                {x.type === "CAPITAL_EXIT" ? "Capital exit" : "Profit"}
              </td>
              <td className={cn(td, "text-ink-2 text-right tabular-nums")}>{formatUsd(x.gross)}</td>
              <td className={cn(td, "text-ink text-right tabular-nums")}>{formatUsd(x.net)}</td>
              <td className={cn(td, "text-ink-2")}>
                {x.coin} · {x.network}
              </td>
              <td className={cn(td, "text-ink-2 font-mono text-xs")} title={x.txid ?? undefined}>
                {x.txid ? shortHash(x.txid, 8, 6) : "—"}
              </td>
              <td className="py-3 align-top">
                <StatusMark tone={STATUS_TONE[x.status]}>{x.status.toLowerCase()}</StatusMark>
                {x.reason ? <span className="text-ink-3 block text-xs">{x.reason}</span> : null}
              </td>
            </tr>
          ))}
        </Table>
      </section>

      <section aria-labelledby="ledger-title" className="mt-16">
        <SectionHead
          index="E"
          id="ledger-title"
          title="Ledger"
          aside={
            <Link
              href={`/admin/ledger?user=${p.id}`}
              className="text-ink-2 hover:text-ink text-xs underline decoration-1 underline-offset-4"
            >
              Full ledger
            </Link>
          }
        />
        <Table
          empty={!d.ledger.length}
          min={720}
          head={
            <>
              <th className={th}>Time (UTC)</th>
              <th className={th}>Event</th>
              <th className={th}>Balance</th>
              <th className={cn(th, "text-right")}>Amount</th>
              <th className={cn(th, "text-right")}>After</th>
              <th className="py-2 font-normal">Note</th>
            </>
          }
        >
          {d.ledger.map((l) => (
            <tr key={l.id} className="border-rule border-b">
              <td className={cn(td, "text-ink-2 tabular-nums")}>
                {when.format(new Date(l.createdAt))}
              </td>
              <td className={cn(td, "text-ink")}>{EVENT_LABEL[l.event]}</td>
              <td className={cn(td, "text-ink-2")}>{BUCKET_LABEL[l.bucket]}</td>
              <td
                className={cn(
                  td,
                  "text-right tabular-nums",
                  l.direction === "CREDIT" ? "text-signal" : "text-ink",
                )}
              >
                {l.direction === "CREDIT" ? "+" : "−"}
                {formatUsd(l.amount)}
              </td>
              <td className={cn(td, "text-ink-2 text-right tabular-nums")}>
                {l.balanceAfter === null ? "—" : formatUsd(l.balanceAfter)}
              </td>
              <td className="text-ink-3 py-3 align-top text-xs">
                {l.note}
                {l.by ? <span className="block">by {l.by}</span> : null}
              </td>
            </tr>
          ))}
        </Table>
      </section>

      <div className="mt-16 grid grid-cols-4 gap-x-4 md:grid-cols-12 md:gap-x-6">
        <section aria-labelledby="kyc-title" className="col-span-4 md:col-span-7">
          <SectionHead index="F" id="kyc-title" title="Identity documents" />
          {latestKyc ? (
            <div className="mt-5">
              <dl className="grid grid-cols-2 gap-x-6 gap-y-4">
                <Fact label="Legal name">{latestKyc.legalName}</Fact>
                <Fact label="Date of birth">{formatDate(latestKyc.dob)}</Fact>
                <Fact label="Country">{countryName(latestKyc.country)}</Fact>
                <Fact label="Submitted">
                  {when.format(new Date(latestKyc.submittedAt))} UTC ·{" "}
                  {latestKyc.status.toLowerCase()}
                </Fact>
              </dl>
              <ul
                className="mt-5 flex flex-wrap gap-3"
                aria-label="Documents (links expire in 15 minutes)"
              >
                {latestKyc.docs.map((doc) => (
                  <li key={doc.label}>
                    {doc.url ? (
                      <a
                        href={doc.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-ink inline-flex items-center gap-1.5 text-sm underline decoration-1 underline-offset-4"
                      >
                        {doc.label}
                        <ExternalLink aria-hidden className="size-3.5" />
                      </a>
                    ) : (
                      <span className="text-ink-3 text-sm">{doc.label} missing</span>
                    )}
                  </li>
                ))}
              </ul>
              {d.kyc.length > 1 ? (
                <p className="text-ink-3 mt-4 text-xs">
                  {d.kyc.length - 1} earlier submission{d.kyc.length > 2 ? "s" : ""}:{" "}
                  {d.kyc
                    .slice(1)
                    .map(
                      (k) =>
                        `${formatDate(k.submittedAt)} ${k.status.toLowerCase()}${k.rejectionReason ? ` (${k.rejectionReason})` : ""}`,
                    )
                    .join("; ")}
                </p>
              ) : null}
              {latestKyc.status === "PENDING" ? (
                <Link href="/admin?tab=kyc" className="l-btn l-btn--secondary mt-5 inline-flex">
                  Review in the KYC queue
                </Link>
              ) : null}
            </div>
          ) : (
            <p className="text-ink-3 mt-5 text-sm">No documents submitted.</p>
          )}
        </section>

        <section
          aria-labelledby="refs-title"
          className="col-span-4 mt-16 md:col-span-4 md:col-start-9 md:mt-0"
        >
          <SectionHead index="G" id="refs-title" title="Referrals" />
          {d.referrals.length ? (
            <ul className="mt-3">
              {d.referrals.map((r) => (
                <li key={r.id} className="border-rule border-b">
                  <Link
                    href={`/admin/users/${r.id}`}
                    className="flex items-baseline justify-between gap-4 py-3 text-sm hover:bg-[color-mix(in_srgb,var(--l-ink)_4%,transparent)]"
                  >
                    <span className="text-ink min-w-0 truncate">{r.name || r.email}</span>
                    <span className="text-ink-3 shrink-0 text-xs tabular-nums">
                      {formatDate(r.joinedAt)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-ink-3 mt-5 text-sm">No referrals.</p>
          )}
        </section>
      </div>
    </>
  );
}
