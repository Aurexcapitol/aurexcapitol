import type { Metadata } from "next";
import { requireUser } from "@/features/auth/session";
import { PageHead } from "@/features/packages/page-head";
import { ProfilePanel, SecurityPanel } from "@/features/settings/account-panels";
import { countryName, countryOptions } from "@/features/settings/countries";
import { getSettingsData } from "@/features/settings/data";
import { KycPanel } from "@/features/settings/kyc-panel";
import { SectionHead, StatusMark, type Tone } from "@/features/settings/parts";
import { adultCutoff } from "@/features/settings/schemas";
import { WalletPanel } from "@/features/settings/wallet-panel";

export const metadata: Metadata = { title: "Settings & KYC" };

const KYC_MARK: Record<string, { tone: Tone; label: string }> = {
  APPROVED: { tone: "ok", label: "Verified" },
  PENDING: { tone: "wait", label: "In review" },
  REJECTED: { tone: "bad", label: "Not approved" },
  NOT_SUBMITTED: { tone: "plain", label: "Not verified" },
};

export default async function SettingsPage() {
  await requireUser("/dashboard/settings");
  const d = await getSettingsData();
  const mark = KYC_MARK[d.kyc.status];
  const showForm = d.kyc.status === "NOT_SUBMITTED" || d.kyc.status === "REJECTED";

  return (
    <>
      <PageHead
        index="05"
        label="Settings"
        title="Account and verification."
        lede="Verify your identity, choose where payouts go, and secure your sign-in."
      />

      <div className="mt-12 grid grid-cols-4 gap-x-4 md:mt-16 md:grid-cols-12 md:gap-x-6">
        <section
          id="kyc"
          aria-labelledby="kyc-title"
          className="col-span-4 scroll-mt-24 md:col-span-7"
        >
          <SectionHead
            index="A"
            id="kyc-title"
            title="Identity verification"
            aside={<StatusMark tone={mark.tone}>{mark.label}</StatusMark>}
          />
          <div className="mt-5">
            <KycPanel
              status={d.kyc.status}
              rejectionReason={d.kyc.rejectionReason}
              latest={d.kyc.latest}
              countries={showForm ? countryOptions() : []}
              countryLabel={d.kyc.latest ? countryName(d.kyc.latest.country) : null}
              defaultName={d.fullName}
              maxDob={adultCutoff(new Date(d.now))}
            />
          </div>
        </section>

        <section
          id="wallet"
          aria-labelledby="wallet-title"
          className="col-span-4 mt-16 scroll-mt-24 md:col-span-4 md:col-start-9 md:mt-0"
        >
          <SectionHead index="B" id="wallet-title" title="Payout wallet" />
          <div className="mt-5">
            <WalletPanel
              wallet={d.wallet}
              rails={d.rails}
              payoutPending={d.payoutPending}
              now={d.now}
            />
          </div>
        </section>

        <section
          id="security"
          aria-labelledby="security-title"
          className="col-span-4 mt-16 scroll-mt-24 md:col-span-7 md:mt-24"
        >
          <SectionHead index="C" id="security-title" title="Sign-in security" />
          <SecurityPanel totpEnabled={d.totpEnabled} isAdmin={d.isAdmin} />
        </section>

        <section
          id="profile"
          aria-labelledby="profile-title"
          className="col-span-4 mt-16 scroll-mt-24 md:col-span-4 md:col-start-9 md:mt-24"
        >
          <SectionHead index="D" id="profile-title" title="Profile" />
          <ProfilePanel
            fullName={d.fullName}
            email={d.email}
            memberSince={d.memberSince}
            referralCode={d.referralCode}
          />
        </section>
      </div>
    </>
  );
}
