import { cn, formatDate, formatUsd, shortHash } from "@/lib/utils";
import type { DepositRow } from "./data";

const STATUS = {
  PENDING: { label: "Under review", mark: "bg-caution" },
  APPROVED: { label: "Approved", mark: "bg-signal-mark" },
  REJECTED: { label: "Rejected", mark: "bg-critical" },
} as const;

export function DepositStatus({ status }: { status: DepositRow["status"] }) {
  const s = STATUS[status];
  return (
    <span className="text-ink inline-flex items-center gap-2 text-sm whitespace-nowrap">
      <span aria-hidden className={cn("size-2 shrink-0", s.mark)} />
      {s.label}
    </span>
  );
}

function coinAmount(d: DepositRow) {
  if (d.coin === "USDT" || d.coin === "USDC")
    return `${formatUsd(d.coinAmount).slice(1)} ${d.coin}`;
  return `${Number(d.coinAmount.toFixed(8))} ${d.coin}`;
}

export function DepositHistory({ rows }: { rows: DepositRow[] }) {
  return (
    <section aria-labelledby="deposits-title" className="mt-20 md:mt-28">
      <div className="border-ink flex items-baseline justify-between gap-4 border-t-2 pt-4">
        <h2 id="deposits-title" className="text-base font-medium">
          Deposit history
        </h2>
        <p className="text-ink-3 text-xs">Reviewed against the blockchain, usually within 24 h</p>
      </div>

      {rows.length === 0 ? (
        <p className="text-ink-3 border-rule border-b py-8 text-sm">
          No deposits yet. Your submissions and their review status will appear here.
        </p>
      ) : (
        <>
          <table className="mt-2 hidden w-full text-sm md:table">
            <thead>
              <tr className="text-ink-3 border-rule border-b text-left text-xs">
                {["Submitted", "Tier", "Sent", "Value", "Transaction", "Status"].map((h, i) => (
                  <th
                    key={h}
                    scope="col"
                    className={cn("py-3 font-normal", i === 3 && "text-right", i === 4 && "pl-6")}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((d) => (
                <tr key={d.id} className="border-rule border-b align-top">
                  <td className="text-ink-3 py-3.5 whitespace-nowrap">{formatDate(d.createdAt)}</td>
                  <td className="text-ink py-3.5">
                    {d.tierName}
                    <span className="text-ink-3 block text-xs">
                      {d.topUp ? "Top-up / upgrade" : "Initial deposit"}
                    </span>
                  </td>
                  <td className="text-ink-2 py-3.5 whitespace-nowrap">
                    {coinAmount(d)}
                    <span className="text-ink-3 block text-xs">{d.network}</span>
                  </td>
                  <td className="text-ink py-3.5 text-right font-medium whitespace-nowrap">
                    {formatUsd(d.confirmedUsd ?? d.usd)}
                    {d.confirmedUsd !== null && d.confirmedUsd !== d.usd ? (
                      <span className="text-ink-3 block text-xs font-normal">
                        claimed {formatUsd(d.usd)}
                      </span>
                    ) : null}
                  </td>
                  <td className="text-ink-2 py-3.5 pl-6 font-mono text-xs" title={d.txid}>
                    {shortHash(d.txid, 10, 6)}
                  </td>
                  <td className="py-3.5">
                    <DepositStatus status={d.status} />
                    {d.rejectionReason ? (
                      <span className="text-ink-2 mt-1 block max-w-[28ch] text-xs">
                        {d.rejectionReason}
                      </span>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <ul className="md:hidden">
            {rows.map((d) => (
              <li key={d.id} className="border-rule border-b py-4">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-ink text-sm">
                      {d.tierName} · {d.topUp ? "Top-up" : "Initial"}
                    </p>
                    <p className="text-ink-3 mt-1 text-xs">
                      {formatDate(d.createdAt)} · {coinAmount(d)} on {d.network}
                    </p>
                  </div>
                  <p className="text-ink shrink-0 text-sm font-medium">
                    {formatUsd(d.confirmedUsd ?? d.usd)}
                  </p>
                </div>
                <div className="mt-2 flex items-center justify-between gap-4">
                  <DepositStatus status={d.status} />
                  <span className="text-ink-3 font-mono text-xs">{shortHash(d.txid, 8, 6)}</span>
                </div>
                {d.rejectionReason ? (
                  <p className="text-ink-2 mt-2 text-xs">{d.rejectionReason}</p>
                ) : null}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
