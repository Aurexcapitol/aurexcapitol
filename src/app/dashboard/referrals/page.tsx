import type { Metadata } from "next";
import { requireUser } from "@/features/auth/session";
import { PageHead } from "@/features/packages/page-head";
import { getReferralData } from "@/features/referrals/data";
import {
  EarningsLog,
  EligibilityPanel,
  RefereeList,
  ReferralFigures,
} from "@/features/referrals/sections";
import { ShareLink } from "@/features/referrals/share-link";
import { formatPct } from "@/lib/utils";

export const metadata: Metadata = { title: "Referrals" };

export default async function ReferralsPage() {
  await requireUser("/dashboard/referrals");
  const data = await getReferralData();

  return (
    <>
      <PageHead
        index="04"
        label="Referrals"
        title="Share and earn."
        lede={`Earn ${formatPct(data.commissionPct)} of the daily profit of every investor you refer directly, on each day you both hold an active investment. It collects in your pending referral balance and moves to withdrawable when your own cycle ends.`}
      />

      <ReferralFigures data={data} />

      <div className="mt-16 grid grid-cols-4 gap-x-4 md:mt-24 md:grid-cols-12 md:gap-x-6">
        <section aria-labelledby="share-title" className="col-span-4 md:col-span-7">
          <div className="border-ink flex items-baseline gap-4 border-t-2 pt-4">
            <span className="text-ink-3 t-index">A</span>
            <h2 id="share-title" className="text-base font-medium">
              Share your link
            </h2>
          </div>
          <div className="mt-5">
            <ShareLink link={data.link} code={data.code} />
          </div>
        </section>

        <section
          aria-labelledby="elig-title"
          className="col-span-4 mt-16 md:col-span-4 md:col-start-9 md:mt-0"
        >
          <div className="border-ink flex items-baseline gap-4 border-t-2 pt-4">
            <span className="text-ink-3 t-index">B</span>
            <h2 id="elig-title" className="text-base font-medium">
              Eligibility
            </h2>
          </div>
          <EligibilityPanel data={data} />
        </section>
      </div>

      <RefereeList rows={data.referees} />
      <EarningsLog rows={data.earnings} />
    </>
  );
}
