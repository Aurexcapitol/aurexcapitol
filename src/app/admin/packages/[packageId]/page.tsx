import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getLockedTerms, getTier, listTiers, toTierRefs } from "@/features/admin/packages-data";
import { TierForm } from "@/features/admin/tier-form";
import { requireAdmin } from "@/features/auth/session";
import { PageHead } from "@/features/packages/page-head";
import { Notice } from "@/features/settings/parts";
import { formatUsd } from "@/lib/utils";

export const metadata: Metadata = { title: "Edit tier" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function EditTierPage({ params }: PageProps<"/admin/packages/[packageId]">) {
  const { packageId } = await params;
  await requireAdmin(`/admin/packages/${packageId}`);
  if (!UUID.test(packageId)) notFound();
  const [tier, locked, all] = await Promise.all([
    getTier(packageId),
    getLockedTerms(packageId),
    listTiers(),
  ]);
  if (!tier) notFound();
  const s = tier.stats;

  return (
    <>
      <PageHead
        index="03"
        label="Packages"
        title={tier.name}
        lede={
          s.investors
            ? `${s.investors} investor${s.investors === 1 ? "" : "s"} · ${formatUsd(s.principal)} invested on this tier.`
            : "Nobody is invested on this tier yet."
        }
        back={
          <Link
            href="/admin/packages"
            className="text-ink-2 hover:text-ink inline-flex items-center gap-2 text-sm tracking-normal normal-case"
          >
            <ArrowLeft aria-hidden className="size-4" />
            All tiers
          </Link>
        }
      />

      {locked.length ? (
        <Notice tone="plain" title="Locked terms on this tier" className="mt-10">
          <ul>
            {locked.map((g) => (
              <li key={`${g.pct}-${g.cycle}-${g.notice}`}>
                {g.count} investor{g.count === 1 ? "" : "s"}: {g.pct}% per {g.cycle}-day cycle,{" "}
                {g.notice}-day exit notice
                {g.pct === tier.targetPct &&
                g.cycle === tier.cycleDays &&
                g.notice === tier.exitNoticeDays
                  ? " (current terms)"
                  : " (earlier terms)"}
              </li>
            ))}
          </ul>
          <p className="mt-1">
            Saving changes never alters these. An investor moves to the current terms only when a
            top-up is approved.
          </p>
        </Notice>
      ) : null}

      <div className="mt-12 md:mt-16">
        <TierForm key={tier.updatedAt} tier={tier} others={toTierRefs(all, tier.id)} />
      </div>
    </>
  );
}
