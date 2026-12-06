import type { Metadata } from "next";
import Link from "next/link";
import { FormMessage } from "@/features/auth/components/form-parts";
import { getDeposits, getInvestorContext, getTiers } from "@/features/packages/data";
import { DepositHistory } from "@/features/packages/deposit-history";
import { PageHead } from "@/features/packages/page-head";
import { TierList } from "@/features/packages/tier-list";
import { formatDate, formatUsd } from "@/lib/utils";

export const metadata: Metadata = { title: "Packages" };

export default async function PackagesPage({ searchParams }: PageProps<"/dashboard/packages">) {
  const params = await searchParams;
  const [tiers, deposits] = await Promise.all([getTiers(), getDeposits()]);
  const ctx = await getInvestorContext(deposits);
  const active = ctx.holding?.status === "ACTIVE" ? ctx.holding : null;
  const current = active ? tiers.find((t) => t.id === active.packageId) : null;

  return (
    <>
      <PageHead
        index="02"
        label="Packages"
        title={active ? "Top up or upgrade." : "Choose your tier."}
        lede={
          active
            ? `You hold ${formatUsd(active.principal)} in ${current?.name ?? "your tier"}. Top up within your tier, or upgrade when your new total fits a higher one. Accrued profit unlocks to withdrawable when an upgrade is approved.`
            : "Each tier locks its target, cycle length and exit notice when your deposit is approved. Targets are variable and not guaranteed."
        }
      />

      <div className="mt-10 flex flex-col gap-3 empty:hidden">
        {params.submitted ? (
          <FormMessage
            ok
            message="Deposit submitted. We'll verify the transaction on-chain and email you once it's reviewed."
          />
        ) : null}
        {ctx.pending && !params.submitted ? (
          <div
            role="status"
            className="border-rule text-ink border border-l-2 border-l-[var(--l-caution)] px-4 py-3 text-sm leading-relaxed"
          >
            <span className="font-medium">Deposit under review.</span> {formatUsd(ctx.pending.usd)}{" "}
            for {ctx.pending.tierName}, submitted {formatDate(ctx.pending.createdAt)}. You can
            submit another once it&apos;s reviewed.
          </div>
        ) : null}
        {ctx.holding?.status === "EXIT_PENDING" ? (
          <div
            role="status"
            className="border-rule text-ink border border-l-2 border-l-[var(--l-caution)] px-4 py-3 text-sm"
          >
            Deposits are paused while your capital exit is in progress.{" "}
            <Link href="/dashboard/withdrawals" className="underline underline-offset-4">
              View exit status
            </Link>
          </div>
        ) : null}
      </div>

      <div className="mt-14 md:mt-20">
        <TierList tiers={tiers} ctx={ctx} />
      </div>

      <DepositHistory rows={deposits} />
    </>
  );
}
