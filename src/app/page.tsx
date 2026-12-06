import type { Viewport } from "next";
import { getLandingData } from "@/features/landing/data";
import { EstimatorPanel } from "@/features/landing/estimator-panel";
import {
  CONTAINER,
  Faq,
  Hero,
  HowItWorks,
  RecentPayouts,
  SectionHead,
  SiteFooter,
  Strategy,
  Testimonials,
  Tiers,
} from "@/features/landing/sections";
import { SiteNav } from "@/features/landing/site-nav";
import "@/features/landing/landing.css";

// Public marketing page. Data is anonymous and cookie-less, so the page is
// statically rendered and refreshed every minute (payouts, tiers, toggles).
export const revalidate = 60;

// The landing page follows the visitor's light/dark preference.
export const viewport: Viewport = {
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FFFFFF" },
    { media: "(prefers-color-scheme: dark)", color: "#090D16" },
  ],
};

export default async function HomePage() {
  const data = await getLandingData();

  // Sections are numbered like a manual; optional ones keep the count gapless.
  let next = 5;
  const payoutsIndex = data.payouts.length ? String(next++).padStart(2, "0") : "";
  const testimonialsIndex = data.testimonials.length ? String(next++).padStart(2, "0") : "";
  const faqIndex = String(next).padStart(2, "0");

  return (
    <div className="landing swiss flex min-h-full flex-1 flex-col">
      <SiteNav />
      <main className="flex-1">
        <Hero />
        <Strategy />
        <HowItWorks />
        <section
          id="estimator"
          aria-labelledby="estimator-title"
          className="scroll-mt-16 py-20 md:py-32"
        >
          <div className={CONTAINER}>
            <SectionHead
              id="estimator"
              index="03"
              label="Estimator"
              title="See what a cycle could earn."
              lede="The same arithmetic the daily engine uses, at the baseline target rate. A projection, not a promise."
            />
            <div className="mt-16 md:mt-24">
              <EstimatorPanel packages={data.packages} />
            </div>
          </div>
        </section>
        <Tiers packages={data.packages} />
        <RecentPayouts payouts={data.payouts} index={payoutsIndex} />
        <Testimonials testimonials={data.testimonials} index={testimonialsIndex} />
        <Faq index={faqIndex} />
      </main>
      <SiteFooter footer={data.footer} />
    </div>
  );
}
