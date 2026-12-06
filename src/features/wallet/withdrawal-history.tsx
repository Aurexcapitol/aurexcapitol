import { ArrowUpRight } from "lucide-react";
import { cn, formatDate, formatUsd, shortHash } from "@/lib/utils";
import type { WithdrawalRow } from "./data";

const STATUS = {
  PENDING: { label: "Processing", mark: "bg-caution" },
  PAID: { label: "Paid", mark: "bg-signal-mark" },
  REJECTED: { label: "Rejected · refunded", mark: "bg-critical" },
} as const;

function Status({ row }: { row: WithdrawalRow }) {
  const s = STATUS[row.status];
  return (
    <span className="text-ink inline-flex items-center gap-2 text-sm whitespace-nowrap">
      <span aria-hidden className={cn("size-2 shrink-0", s.mark)} />
      {row.type === "CAPITAL_EXIT" && row.status === "REJECTED" ? "Rejected" : s.label}
    </span>
  );
}

function Tx({ row }: { row: WithdrawalRow }) {
  if (!row.txid) return <span className="text-ink-3">—</span>;
  return row.explorerUrl ? (
    <a
      href={row.explorerUrl}
      target="_blank"
      rel="noopener noreferrer"
      className="text-ink inline-flex items-center gap-1 font-mono text-xs underline decoration-1 underline-offset-4"
    >
      {shortHash(row.txid, 8, 6)}
      <ArrowUpRight aria-hidden className="size-3" />
      <span className="sr-only">(opens block explorer)</span>
    </a>
  ) : (
    <span className="font-mono text-xs">{shortHash(row.txid, 8, 6)}</span>
  );
}

export function WithdrawalHistory({ rows }: { rows: WithdrawalRow[] }) {
  return (
    <section aria-labelledby="wd-title" className="mt-20 md:mt-28">
      <div className="border-ink flex items-baseline justify-between gap-4 border-t-2 pt-4">
        <h2 id="wd-title" className="text-base font-medium">
          Withdrawal history
        </h2>
        <p className="text-ink-3 text-xs">Paid transactions link to the block explorer</p>
      </div>

      {rows.length === 0 ? (
        <p className="text-ink-3 border-rule border-b py-8 text-sm">
          No withdrawals yet. Requests and payouts will appear here with their transaction links.
        </p>
      ) : (
        <>
          <table className="mt-2 hidden w-full text-sm md:table">
            <thead>
              <tr className="text-ink-3 border-rule border-b text-left text-xs">
                <th scope="col" className="py-3 font-normal">
                  Requested
                </th>
                <th scope="col" className="py-3 font-normal">
                  Type
                </th>
                <th scope="col" className="py-3 text-right font-normal">
                  Amount
                </th>
                <th scope="col" className="py-3 text-right font-normal">
                  Fee
                </th>
                <th scope="col" className="py-3 text-right font-normal">
                  Received
                </th>
                <th scope="col" className="py-3 pl-8 font-normal">
                  To
                </th>
                <th scope="col" className="py-3 font-normal">
                  Status
                </th>
                <th scope="col" className="py-3 font-normal">
                  Transaction
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((w) => (
                <tr key={w.id} className="border-rule border-b align-top">
                  <td className="text-ink-3 py-3.5 whitespace-nowrap">
                    {formatDate(w.requestedAt)}
                  </td>
                  <td className="text-ink py-3.5">
                    {w.type === "CAPITAL_EXIT" ? "Capital exit" : "Cycle profit"}
                  </td>
                  <td className="text-ink-2 py-3.5 text-right whitespace-nowrap">
                    {formatUsd(w.gross)}
                  </td>
                  <td className="text-ink-3 py-3.5 text-right whitespace-nowrap">
                    − {formatUsd(w.fee)}
                  </td>
                  <td className="text-ink py-3.5 text-right font-medium whitespace-nowrap">
                    {formatUsd(w.net)}
                  </td>
                  <td className="text-ink-2 py-3.5 pl-8 whitespace-nowrap">
                    {w.coin} · {w.network}
                    <span className="text-ink-3 block font-mono text-xs" title={w.destination}>
                      {shortHash(w.destination, 6, 4)}
                    </span>
                  </td>
                  <td className="py-3.5">
                    <Status row={w} />
                    {w.rejectionReason ? (
                      <span className="text-ink-2 mt-1 block max-w-[24ch] text-xs">
                        {w.rejectionReason}
                      </span>
                    ) : null}
                  </td>
                  <td className="py-3.5">
                    <Tx row={w} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <ul className="md:hidden">
            {rows.map((w) => (
              <li key={w.id} className="border-rule border-b py-4">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-ink text-sm">
                      {w.type === "CAPITAL_EXIT" ? "Capital exit" : "Cycle profit"}
                    </p>
                    <p className="text-ink-3 mt-1 text-xs">
                      {formatDate(w.requestedAt)} · {w.coin} on {w.network} · fee {formatUsd(w.fee)}
                    </p>
                  </div>
                  <p className="text-ink shrink-0 text-sm font-medium">{formatUsd(w.net)}</p>
                </div>
                <div className="mt-2 flex items-center justify-between gap-4">
                  <Status row={w} />
                  <Tx row={w} />
                </div>
                {w.rejectionReason ? (
                  <p className="text-ink-2 mt-2 text-xs">{w.rejectionReason}</p>
                ) : null}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
