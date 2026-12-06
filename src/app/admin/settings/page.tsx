import type { Metadata } from "next";
import { requireAdmin } from "@/features/auth/session";
import { getSettingsPage, maskName } from "@/features/admin/settings-data";
import {
  FeedSwitch,
  FeedToggle,
  GeneralForm,
  NetworkEditor,
  TestimonialEditor,
  WalletEditor,
} from "@/features/admin/settings-tools";
import { PageHead } from "@/features/packages/page-head";
import { SectionHead, StatusMark } from "@/features/settings/parts";
import { cn, formatUsd } from "@/lib/utils";

export const metadata: Metadata = { title: "Settings" };

const when = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
});

const th = "py-2 pr-4 font-normal";

export default async function SettingsPage() {
  await requireAdmin("/admin/settings");
  const s = await getSettingsPage();
  const g = s.general;
  const today = s.today;
  const shownCount = s.feed.filter((f) => f.shown).length;

  return (
    <>
      <PageHead
        index="05"
        label="Settings"
        title="Settings."
        lede={
          <>
            Every change here is written to the audit log.
            {g.updatedBy
              ? ` Last changed by ${g.updatedBy}, ${when.format(new Date(g.updatedAt))} UTC.`
              : ""}{" "}
            Pause and the profit multiplier live on the Command page.
          </>
        }
      />

      <section aria-labelledby="general-title" className="mt-12 md:mt-16">
        <SectionHead index="A" id="general-title" title="Limits, commission and contact" />
        <div className="mt-6 max-w-3xl">
          <GeneralForm g={g} />
        </div>
      </section>

      <section aria-labelledby="networks-title" className="mt-16 md:mt-24">
        <SectionHead
          index="B"
          id="networks-title"
          title="Payout networks"
          aside={<NetworkEditor n={null} />}
        />
        <p className="text-ink-2 mt-4 max-w-[60ch] text-sm leading-relaxed">
          Payouts go out in USDT or USDC on these rails. The flat fee is deducted from each payout.
        </p>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="text-ink-3 text-left text-xs">
              <tr className="border-rule border-b">
                <th className={th}>Network</th>
                <th className={cn(th, "text-right")}>Flat fee</th>
                <th className={th}>Explorer</th>
                <th className={cn(th, "text-right")}>Investors using it</th>
                <th className={th}>Status</th>
                <th className="py-2 font-normal">
                  <span className="sr-only">Edit</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {s.networks.map((n) => (
                <tr key={n.id} className="border-rule border-b">
                  <td className="text-ink py-3 pr-4 font-medium">
                    {n.coin} · {n.network}
                  </td>
                  <td className="text-ink py-3 pr-4 text-right tabular-nums">{formatUsd(n.fee)}</td>
                  <td
                    className="text-ink-3 max-w-[24ch] truncate py-3 pr-4 text-xs"
                    title={n.explorerUrl}
                  >
                    {n.explorerUrl ? new URL(n.explorerUrl.replace("{txid}", "x")).host : "—"}
                  </td>
                  <td className="text-ink-2 py-3 pr-4 text-right tabular-nums">{n.investors}</td>
                  <td className="py-3 pr-4">
                    <StatusMark tone={n.active ? "ok" : "plain"}>
                      {n.active ? "Active" : "Paused"}
                    </StatusMark>
                  </td>
                  <td className="py-1 text-right">
                    <NetworkEditor key={JSON.stringify(n)} n={n} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="wallets-title" className="mt-16 md:mt-24">
        <SectionHead
          index="C"
          id="wallets-title"
          title="Deposit wallets"
          aside={<WalletEditor w={null} />}
        />
        <p className="text-ink-2 mt-4 max-w-[60ch] text-sm leading-relaxed">
          Receiving addresses shown to investors after they accept the risk terms. Turn a wallet off
          rather than editing its address if deposits may still be in flight.
        </p>
        <ul className="mt-4">
          {s.wallets.map((w) => (
            <li
              key={w.id}
              className="border-rule grid grid-cols-[1fr_auto] items-start gap-x-4 gap-y-1 border-b py-4 md:grid-cols-[12rem_1fr_9rem_auto]"
            >
              <span className="text-ink text-sm font-medium">
                {w.coin} · {w.network}
                <span className="text-ink-3 block text-xs font-normal">
                  {w.scope === "VIP_ONLY" ? "VIP tiers only" : "All tiers"} · {w.deposits} deposit
                  {w.deposits === 1 ? "" : "s"}
                </span>
              </span>
              <span className="col-span-2 row-start-2 min-w-0 md:col-span-1 md:row-start-auto">
                <span className="text-ink block font-mono text-[13px] break-all" title={w.address}>
                  {w.address}
                </span>
                {w.instructions ? (
                  <span className="text-ink-3 mt-1 block text-xs">{w.instructions}</span>
                ) : null}
              </span>
              <span className="hidden md:block">
                <StatusMark tone={w.active ? "ok" : "plain"}>
                  {w.active ? "Active" : "Off"}
                </StatusMark>
              </span>
              <span className="col-start-2 row-start-1 flex items-center gap-2 md:col-start-auto md:row-start-auto">
                <span className="md:hidden">
                  <StatusMark tone={w.active ? "ok" : "plain"}>
                    {w.active ? "Active" : "Off"}
                  </StatusMark>
                </span>
                <WalletEditor key={JSON.stringify(w)} w={w} />
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="feed-title" className="mt-16 md:mt-24">
        <SectionHead index="D" id="feed-title" title="Homepage payout feed" />
        <div className="border-rule mt-5 flex flex-wrap items-center justify-between gap-4 border px-4 py-4">
          <div>
            <StatusMark tone={g.feedEnabled ? "ok" : "plain"}>
              {g.feedEnabled ? "Feed is on" : "Feed is off"}
            </StatusMark>
            <p className="text-ink-3 mt-1 text-xs">
              Lists real PAID payouts only, with masked names and no wallet. {shownCount} of the
              latest {s.feed.length} {s.feed.length === 1 ? "is" : "are"} visible.
            </p>
          </div>
          <FeedSwitch enabled={g.feedEnabled} />
        </div>
        {s.feed.length ? (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="text-ink-3 text-left text-xs">
                <tr className="border-rule border-b">
                  <th className={th}>Paid (UTC)</th>
                  <th className={th}>Investor</th>
                  <th className={th}>Shown as</th>
                  <th className={cn(th, "text-right")}>Amount</th>
                  <th className={th}>Rail</th>
                  <th className="py-2 text-right font-normal">On homepage</th>
                </tr>
              </thead>
              <tbody>
                {s.feed.map((f) => (
                  <tr key={f.id} className={cn("border-rule border-b", !f.shown && "text-ink-3")}>
                    <td className="py-2.5 pr-4 tabular-nums">{when.format(new Date(f.paidAt))}</td>
                    <td className={cn("py-2.5 pr-4", f.shown && "text-ink")}>{f.name}</td>
                    <td className="py-2.5 pr-4">{maskName(f.name)}</td>
                    <td
                      className={cn("py-2.5 pr-4 text-right tabular-nums", f.shown && "text-ink")}
                    >
                      {formatUsd(f.net)}
                    </td>
                    <td className="py-2.5 pr-4">
                      {f.coin} · {f.network}
                    </td>
                    <td className="py-1 text-right whitespace-nowrap">
                      <span className="text-xs">{f.shown ? "Shown" : "Hidden"}</span>
                      <FeedToggle id={f.id} shown={f.shown} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-ink-3 mt-4 text-sm">No payouts have been paid yet.</p>
        )}
      </section>

      <section aria-labelledby="tm-title" className="mt-16 md:mt-24">
        <SectionHead
          index="E"
          id="tm-title"
          title="Testimonials"
          aside={<TestimonialEditor t={null} today={today} />}
        />
        <p className="text-ink-2 mt-4 max-w-[60ch] text-sm leading-relaxed">
          Only quotes from investors with an approved deposit, published with their recorded
          consent.
        </p>
        {s.testimonials.length ? (
          <ul className="mt-4">
            {s.testimonials.map((t) => (
              <li
                key={t.id}
                className="border-rule flex items-start justify-between gap-4 border-b py-4"
              >
                <div className="min-w-0">
                  <p className="text-ink text-sm leading-relaxed">“{t.body}”</p>
                  <p className="text-ink-3 mt-1.5 text-xs">
                    {t.name}
                    {t.location ? `, ${t.location}` : ""} · {t.investorEmail} · consent{" "}
                    {t.consentDate}
                    {t.rating ? ` · ${t.rating}/5` : ""}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <StatusMark tone={t.published ? "ok" : "plain"}>
                    {t.published ? "Published" : "Draft"}
                  </StatusMark>
                  <TestimonialEditor key={JSON.stringify(t)} t={t} today={today} />
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-ink-3 mt-4 text-sm">No testimonials yet.</p>
        )}
      </section>

      <p className="text-ink-3 mt-16 text-xs">
        Investors accept risk terms version {g.riskTermsVersion} before deposit wallets are shown.
      </p>
    </>
  );
}
