import type { Metadata } from "next";
import { getOverview, getTradingStatus } from "@/features/dashboard/overview";
import {
  CycleSection,
  KpiRow,
  NoInvestment,
  Notices,
  OverviewHeader,
  RecentActivity,
} from "@/features/dashboard/overview-sections";

export const metadata: Metadata = { title: "Overview" };

export default async function OverviewPage() {
  const [data, status] = await Promise.all([getOverview(), getTradingStatus()]);
  const live = data.investment && data.investment.status !== "CLOSED" ? data.investment : null;

  return (
    <>
      <OverviewHeader
        firstName={data.firstName}
        investment={data.investment}
        returning={data.activity.length > 0 || !!data.investment}
      />
      <KpiRow investment={data.investment} />
      <Notices investment={data.investment} pendingDeposit={data.pendingDeposit} />
      {live ? (
        <CycleSection investment={live} status={status} />
      ) : (
        <NoInvestment hasPending={!!data.pendingDeposit} />
      )}
      <RecentActivity rows={data.activity} />
    </>
  );
}
