import type { Metadata } from "next";
import { requireUser } from "@/features/auth/session";
import { PageHead } from "@/features/packages/page-head";
import { getWalletData, withdrawalChecks } from "@/features/wallet/data";
import { ExitPanel } from "@/features/wallet/exit-panel";
import { WithdrawalHistory } from "@/features/wallet/withdrawal-history";
import { WithdrawPanel } from "@/features/wallet/withdraw-panel";
import { cn, formatUsd } from "@/lib/utils";

export const metadata: Metadata = { title: "Wallet" };

export default async function WalletPage() {
  const user = await requireUser("/dashboard/withdrawals");
  const data = await getWalletData(user.id);
  const now = data.now;
  const i = data.investment;
  const exiting = i?.status === "EXIT_PENDING";
  const exitPayout = data.withdrawals.find((w) => w.type === "CAPITAL_EXIT") ?? null;

  const balances = [
    {
      label: "Unlocked withdrawable",
      value: i?.withdrawable ?? 0,
      note: "Available to withdraw now",
      lead: true,
    },
    {
      label: "Current cycle accrued",
      value: i?.accrued ?? 0,
      note: exiting ? "Paid out with your principal" : "Unlocks at cycle end",
    },
    {
      label: "Locked principal",
      value: i?.principal ?? 0,
      note: exiting ? "Unlocking after notice" : "Released by capital exit",
    },
  ];

  return (
    <>
      <PageHead
        index="03"
        label="Wallet"
        title="Withdraw and exit."
        lede="Withdraw unlocked profit to your whitelisted wallet, or request a full capital exit. Every movement is recorded in your ledger."
      />

      <dl className="border-ink mt-12 grid grid-cols-1 border-t-2 sm:grid-cols-3 md:mt-16">
        {balances.map((b, n) => (
          <div
            key={b.label}
            className={cn(
              "border-rule border-b py-5 sm:border-b-0 sm:pb-0",
              n > 0 && "sm:border-l sm:pl-6",
            )}
          >
            <dt className="text-ink-3 text-xs">{b.label}</dt>
            <dd className="mt-3">
              <span
                className={cn(
                  "block leading-none font-medium tracking-[-0.035em]",
                  b.lead ? "text-[2.5rem] md:text-[3.25rem]" : "text-[1.75rem] md:text-[2.25rem]",
                  !i ? "text-ink-3" : "text-ink",
                )}
              >
                {formatUsd(b.value)}
              </span>
              <span className="text-ink-3 mt-2 block text-xs">{b.note}</span>
            </dd>
          </div>
        ))}
      </dl>

      <div className="mt-16 grid grid-cols-4 gap-x-4 md:mt-24 md:grid-cols-12 md:gap-x-6">
        <section aria-labelledby="withdraw-title" className="col-span-4 md:col-span-6">
          <div className="border-ink flex items-baseline gap-4 border-t-2 pt-4">
            <span className="text-ink-3 t-index">A</span>
            <h2 id="withdraw-title" className="text-base font-medium">
              Withdraw profit
            </h2>
          </div>
          <div className="mt-2">
            <WithdrawPanel
              checks={withdrawalChecks(data, new Date(now))}
              withdrawable={i?.withdrawable ?? 0}
              minWithdrawal={data.minWithdrawal}
              wallet={data.wallet}
            />
          </div>
        </section>

        <section
          aria-labelledby="exit-title"
          className="col-span-4 mt-16 md:col-span-5 md:col-start-8 md:mt-0"
        >
          <div className="border-ink flex items-baseline gap-4 border-t-2 pt-4">
            <span className="text-ink-3 t-index">B</span>
            <h2 id="exit-title" className="text-base font-medium">
              Capital exit
            </h2>
          </div>
          <div className="mt-5">
            <ExitPanel
              investment={i}
              exitPayout={exitPayout}
              blockedByDeposit={data.hasPendingDeposit}
              now={now}
            />
          </div>
        </section>
      </div>

      <WithdrawalHistory rows={data.withdrawals} />
    </>
  );
}
