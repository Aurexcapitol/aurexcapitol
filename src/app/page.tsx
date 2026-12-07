import type { Viewport } from "next";
import { getLandingData } from "@/features/landing/data";
import { EstimatorPanel } from "@/features/landing/estimator-panel";
import {
  Ambient,
  CONTAINER,
  ClosingCta,
  Faq,
  Hero,
  HowItWorks,
  Marquee,
  RecentPayouts,
  SectionHead,
  SiteFooter,
  Strategy,
  Testimonials,
  Tiers,
} from "@/features/landing/sections";
import { SiteNav } from "@/features/landing/site-nav";
import { ChatFab } from "@/features/support/chat-fab";
import { getSupportContacts } from "@/features/support/contacts";

// Public marketing page. Data is anonymous and cookie-less, so the page is
// statically rendered and refreshed every minute (payouts, tiers, toggles).
export const revalidate = 60;

// The landing page follows the visitor's light/dark preference.
export const viewport: Viewport = {
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F8F7F5" },
    { media: "(prefers-color-scheme: dark)", color: "#0A0913" },
  ],
};

export default async function HomePage() {
  const [data, contacts] = await Promise.all([getLandingData(), getSupportContacts()]);

  return (
    <div className="aurora flex min-h-full flex-1 flex-col overflow-x-clip">
      <Ambient />
      <SiteNav />
      <main className="flex-1">
        <Hero />
        <Marquee />
        <Strategy />
        <HowItWorks />
        <section
          id="estimator"
          aria-labelledby="estimator-title"
          className="scroll-mt-24 py-20 md:py-28"
        >
          <div className={CONTAINER}>
            <SectionHead
              id="estimator"
              center
              label="Estimator"
              title={
                <>
                  See what a cycle <span className="a-grad-text">could earn.</span>
                </>
              }
              lede="The same arithmetic the daily engine uses, at the baseline target rate. A projection, not a promise."
            />
            <div className="mt-14 md:mt-20">
              <EstimatorPanel packages={data.packages} />
            </div>
          </div>
        </section>
        <Tiers packages={data.packages} />
        <RecentPayouts payouts={data.payouts} />
        <Testimonials testimonials={data.testimonials} />
        <Faq />
        <ClosingCta />
      </main>
      <SiteFooter footer={data.footer} />
      <ChatFab contacts={contacts} />
    </div>
  );
}
