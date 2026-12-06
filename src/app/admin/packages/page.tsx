import type { Metadata } from "next";
import { Plus } from "lucide-react";
import Link from "next/link";
import { listTiers, type Visibility } from "@/features/admin/packages-data";
import { requireAdmin } from "@/features/auth/session";
import { PageHead } from "@/features/packages/page-head";
import { StatusMark, type Tone } from "@/features/settings/parts";
import { cn, formatUsd } from "@/lib/utils";

export const metadata: Metadata = { title: "Packages" };

const VIS: Record<Visibility, { tone: Tone; label: string }> = {
  PUBLIC: { tone: "ok", label: "Public" },
  SOLD_OUT: { tone: "wait", label: "Sold out" },
  HIDDEN_INVITE: { tone: "plain", label: "Invite only" },
};

const range = (min: number, max: number | null) =>
  max === null ? `${formatUsd(min)}+` : `${formatUsd(min)} – ${formatUsd(max)}`;

export default async function PackagesPage() {
  await requireAdmin("/admin/packages");
  const tiers = await listTiers();
  const totalPrincipal = tiers.reduce((s, t) => s + t.stats.principal, 0);

  return (
    <>
      <PageHead
        index="03"
        label="Packages"
        title="Tiers."
        lede="Edits apply to new deposits only. Investors already on a tier keep the target, cycle and exit notice they locked in."
      />

      <div className="border-ink mt-12 flex flex-wrap items-center justify-between gap-4 border-t-2 pt-5 md:mt-16">
        <p className="text-ink-3 text-sm">
          {tiers.length} tier{tiers.length === 1 ? "" : "s"} · {formatUsd(totalPrincipal)} invested
        </p>
        <Link href="/admin/packages/new" className="l-btn l-btn--primary">
          <Plus aria-hidden className="size-4" />
          New tier
        </Link>
      </div>

      {tiers.length ? (
        <ul className="mt-4">
          {tiers.map((t) => (
            <li key={t.id} className="border-rule border-b">
              <Link
                href={`/admin/packages/${t.id}`}
                className="grid grid-cols-4 gap-x-4 gap-y-3 py-5 hover:bg-[color-mix(in_srgb,var(--l-ink)_4%,transparent)] md:grid-cols-12 md:gap-x-6"
              >
                <span className="col-span-4 md:col-span-3">
                  <span className="text-ink block text-base font-medium">
                    {t.name}
                    {t.badge ? (
                      <span className="text-ink-3 t-index ml-3 align-middle">{t.badge}</span>
                    ) : null}
                  </span>
                  <span className="mt-1.5 block">
                    <StatusMark tone={VIS[t.visibility].tone}>{VIS[t.visibility].label}</StatusMark>
                  </span>
                </span>
                <span className="col-span-2 md:col-span-2">
                  <span className="text-ink block text-2xl leading-none font-medium tracking-[-0.03em] tabular-nums">
                    {t.targetPct}%
                  </span>
                  <span className="text-ink-3 mt-1.5 block text-xs">
                    per {t.cycleDays}-day cycle
                  </span>
                </span>
                <span className="col-span-2 text-sm md:col-span-3">
                  <span className="text-ink block tabular-nums">
                    {range(t.minDeposit, t.maxDeposit)}
                  </span>
                  <span className="text-ink-3 mt-1 block text-xs">
                    {t.coins.join(", ")} · {t.exitNoticeDays}-day exit notice
                    {t.vipChat ? " · VIP chat" : ""}
                  </span>
                </span>
                <span className="col-span-4 text-sm md:col-span-4 md:text-right">
                  <span className="text-ink block tabular-nums">
                    {t.stats.investors
                      ? `${t.stats.investors} investor${t.stats.investors === 1 ? "" : "s"} · ${formatUsd(t.stats.principal)}`
                      : "No investors"}
                  </span>
                  <span
                    className={cn(
                      "mt-1 block text-xs",
                      t.stats.grandfathered ? "text-caution" : "text-ink-3",
                    )}
                  >
                    {[
                      t.stats.grandfathered ? `${t.stats.grandfathered} on earlier terms` : null,
                      t.stats.pendingDeposits
                        ? `${t.stats.pendingDeposits} deposit${t.stats.pendingDeposits === 1 ? "" : "s"} in review`
                        : null,
                      t.visibility === "HIDDEN_INVITE" ? `${t.stats.invited} invited` : null,
                    ]
                      .filter(Boolean)
                      .join(" · ") || " "}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-ink-3 mt-6 text-sm">No tiers yet. Create the first one.</p>
      )}
    </>
  );
}
