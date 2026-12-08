import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { listTiers, toTierRefs } from "@/features/admin/packages-data";
import { TierForm } from "@/features/admin/tier-form";
import { requireAdmin } from "@/features/auth/session";
import { PageHead } from "@/features/packages/page-head";

export const metadata: Metadata = { title: "New tier" };

export default async function NewTierPage() {
  await requireAdmin("/admin/packages/new");
  const tiers = await listTiers();
  const nextSort = tiers.length ? Math.max(...tiers.map((t) => t.sortOrder)) + 10 : 10;
  return (
    <>
      <PageHead
        index="03"
        label="Packages"
        title="New tier."
        lede="Investors see it as soon as you create it, unless you make it invite-only."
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
      <div className="mt-12 md:mt-16">
        <TierForm tier={null} nextSort={nextSort} others={toTierRefs(tiers)} />
      </div>
    </>
  );
}
