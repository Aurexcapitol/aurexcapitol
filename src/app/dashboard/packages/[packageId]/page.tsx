import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { FormMessage } from "@/features/auth/components/form-parts";
import {
  depositRange,
  getInvestorContext,
  getReveal,
  getTier,
  tierAction,
} from "@/features/packages/data";
import { FundingFlow, StepHead, type FlowWallet } from "@/features/packages/funding-flow";
import { PageHead } from "@/features/packages/page-head";
import { TermsStep } from "@/features/packages/terms-step";
import { range } from "@/features/packages/tier-list";
import { getUsdRate } from "@/lib/rates";
import { createClient } from "@/lib/supabase/server";
import { formatDate, formatUsd } from "@/lib/utils";

export const metadata: Metadata = { title: "Fund your tier" };

export default async function FundTierPage({
  params,
}: PageProps<"/dashboard/packages/[packageId]">) {
  const { packageId } = await params;
  const tier = await getTier(packageId);
  if (!tier) notFound();

  const ctx = await getInvestorContext();
  const action = tierAction(tier, ctx);
  const { principal, min, max } = depositRange(tier, ctx);
  const topUp = action.kind === "topup" || action.kind === "upgrade";
  const rangeText =
    max === null
      ? `${formatUsd(min)} or more`
      : max <= 0
        ? "This tier can't take more principal"
        : min <= 0.01
          ? `Up to ${formatUsd(max)}`
          : `${formatUsd(min)} – ${formatUsd(max)}`;

  const back = (
    <Link href="/dashboard/packages" className="text-ink-2 hover:text-ink flex items-center gap-2">
      <ArrowLeft aria-hidden className="size-3.5" />
      All tiers
    </Link>
  );

  const title =
    action.kind === "topup"
      ? `Top up ${tier.name}.`
      : action.kind === "upgrade"
        ? `Upgrade to ${tier.name}.`
        : `Start ${tier.name}.`;

  const summary = (
    <dl className="mt-10 grid grid-cols-2 gap-x-6 text-sm md:mt-14 md:grid-cols-4">
      {[
        ["Variable target", `${Number(tier.targetPct.toFixed(3))}% per cycle`],
        ["Cycle", `${tier.cycleDays} active days`],
        ["Tier range", range(tier)],
        topUp
          ? ["Your principal", formatUsd(principal)]
          : ["Capital exit", `${tier.exitNoticeDays}-day notice`],
      ].map(([k, v]) => (
        <div key={k} className="border-rule border-b py-3">
          <dt className="text-ink-3 text-xs">{k}</dt>
          <dd className="text-ink mt-1 font-medium">{v}</dd>
        </div>
      ))}
    </dl>
  );

  // Hard blocks first: nothing to accept or send.
  const blocked =
    action.kind === "disabled" || action.kind === "kyc"
      ? action.kind === "kyc"
        ? "This VIP tier needs approved identity verification before you can fund it."
        : `${action.label}.`
      : ctx.pending
        ? `You have a deposit under review (${formatUsd(ctx.pending.usd)}, submitted ${formatDate(ctx.pending.createdAt)}). You can submit another once it's reviewed.`
        : max !== null && max <= 0
          ? "Your principal already fills this tier. Choose a higher tier to add more."
          : null;

  const reveal = blocked ? null : await getReveal(tier.id);

  let body: React.ReactNode;
  if (blocked || reveal?.state === "blocked") {
    body = (
      <div className="mt-12 md:mt-16 md:max-w-[640px]">
        <FormMessage
          message={blocked ?? (reveal?.state === "blocked" ? reveal.message : "")}
          ok={false}
        />
        <div className="mt-6 flex flex-wrap gap-3">
          {action.kind === "kyc" ? (
            <Link href="/dashboard/settings" className="l-btn l-btn--primary">
              Verify identity
            </Link>
          ) : null}
          <Link href="/dashboard/packages" className="l-btn l-btn--secondary">
            Back to tiers
          </Link>
        </div>
      </div>
    );
  } else if (reveal?.state === "needs-terms") {
    const supabase = await createClient();
    const { data: settings } = await supabase
      .from("system_settings")
      .select("risk_terms_version")
      .maybeSingle();
    body = (
      <section aria-labelledby="terms-title" className="mt-14 md:mt-20 md:max-w-[720px]">
        <StepHead n="01" id="terms-title" title="Variable Return & Risk Terms" />
        <p className="text-ink-2 mt-3 mb-6 text-sm leading-relaxed">
          Read and accept these terms to see the deposit wallets for {tier.name}. Your acceptance is
          recorded with the time and terms version.
        </p>
        <TermsStep packageId={tier.id} version={settings?.risk_terms_version ?? "current"} />
      </section>
    );
  } else if (reveal?.state === "revealed") {
    const volatile = reveal.wallets.filter((w) => w.coin === "BTC" || w.coin === "ETH");
    const [wallets, ...rateResults] = await Promise.all([
      Promise.all(
        reveal.wallets.map(async (w): Promise<FlowWallet> => ({
          ...w,
          qrSvg: await QRCode.toString(w.address, {
            type: "svg",
            margin: 1,
            errorCorrectionLevel: "M",
            color: { dark: "#090d16", light: "#ffffff" },
          }),
        })),
      ),
      ...volatile.map((w) => getUsdRate(w.coin as "BTC" | "ETH")),
    ]);
    const rates = Object.fromEntries(
      volatile.flatMap((w, i) => (rateResults[i] ? [[w.coin, rateResults[i]!.rate]] : [])),
    );

    body = (
      <div className="mt-14 md:mt-20">
        <p className="text-ink-3 mb-6 flex items-center gap-2 text-xs">
          <span aria-hidden className="bg-signal-mark size-2" />
          Risk terms accepted {formatDate(reveal.acceptedAt)} · step 01 complete
        </p>
        <FundingFlow
          wallets={wallets}
          acceptanceId={reveal.acceptanceId}
          rangeText={topUp ? `${rangeText} (new total within ${range(tier)})` : rangeText}
          rates={rates}
        />
      </div>
    );
  }

  return (
    <>
      <PageHead
        index="02"
        label="Packages"
        back={back}
        title={title}
        lede={
          topUp
            ? `Your new principal (current ${formatUsd(principal)} plus this deposit) must fall within ${range(tier)}. It's added once the deposit is approved${action.kind === "upgrade" ? `, and your tier terms switch to ${tier.name}` : ""}.`
            : `Send ${rangeText} in a supported coin. Your cycle starts the day after the deposit is approved.`
        }
      />
      {summary}
      {body}
    </>
  );
}
