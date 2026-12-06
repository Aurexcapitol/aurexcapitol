"use client";

import {
  Badge,
  Bar,
  Collapse,
  Count,
  Meter,
  Stage,
  Window,
  type Act,
} from "@/components/stageshow/kit";
import "./hero-stage.css";

// The hero product shot: the investor overview at the moment the 00:00 UTC
// batch credits a day. Plays once when first seen and holds the result
// (a trust page never rewinds money in front of the reader).
//
// Beats: the credit row drops into the ledger; a beat later the accrued
// cycle profit rolls $425 → $450, the day rolls 17 → 18 and the cycle bar
// advances. The held end frame (and the reduced-motion poster) shows the
// labelled illustrative figures: $5,000 principal, Day 18 / 30, $450 accrued.
//
// One lit color: emerald, on the status pill and the cycle bar. Depth comes
// from surface steps on the page's own canvas, never a plate or a glow.

type S = { day: number; credited: boolean };

const CYCLE_DAYS = 30;
const PRINCIPAL = 5000;
const DAILY = 25; // 15% target over 30 active days at the 1.0x baseline

const initial: S = { day: 17, credited: false };
const poster: S = { day: 18, credited: true };

async function script(a: Act<S>) {
  await a.wait(900);
  a.mark("credit");
  a.put({ credited: true });
  await a.wait(520);
  a.mark("accrue");
  a.put({ day: 18 });
}

const usd = (n: number) =>
  `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const TOKENS = {
  "--ss-canvas": "#090d16",
  "--ss-surface": "#111827",
  "--ss-chrome": "#172033",
  "--ss-raised": "#1e293b",
  "--ss-line": "rgba(148, 163, 184, 0.14)",
  "--ss-line-faint": "rgba(148, 163, 184, 0.08)",
  "--ss-text-strong": "#f8fafc",
  "--ss-text": "#94a3b8",
  "--ss-text-faint": "#64748b",
  "--ss-accent": "#10b981",
  "--ss-success": "#10b981",
  "--ss-success-soft": "rgba(16, 185, 129, 0.14)",
  "--ss-success-text": "#34d399",
  "--ss-font": "var(--font-geist-sans), system-ui, sans-serif",
  "--ss-mono": "var(--font-geist-mono), ui-monospace, monospace",
} as const;

export function HeroStage() {
  return (
    <Stage<S>
      width={760}
      height={440}
      compact={{ below: 640, width: 358, height: 420 }}
      theme="dark"
      tokens={TOKENS}
      initial={initial}
      poster={poster}
      script={script}
      play="once"
      className="ax-hero"
    >
      {(s, _rect, layout) => (
        <Window
          url="app.aurexcapital.com/dashboard"
          urlShape="pill"
          className="ax-win"
          sidebarWidth={156}
          sidebar={layout === "compact" ? undefined : <Side />}
        >
          <div className="ax-body">
            <header className="ax-head">
              <Badge tone="neutral" className="ax-illustrative">
                Illustrative portfolio preview
              </Badge>
              <Badge tone="success" dot className="ax-status">
                Active trading · 1.0x baseline
              </Badge>
            </header>

            <div className="ax-kpis">
              <div className="ax-kpi">
                <span className="ax-kpi__label">Active locked principal</span>
                <span className="ax-kpi__value">{usd(PRINCIPAL)}</span>
              </div>
              <div className="ax-kpi">
                <span className="ax-kpi__label">Accrued cycle profit</span>
                <Count
                  className="ax-kpi__value"
                  value={s.day * DAILY}
                  format={usd}
                  duration={700}
                />
              </div>
            </div>

            <div className="ax-cycle">
              <div className="ax-cycle__top">
                <span className="ax-kpi__label">Cycle progress</span>
                <span className="ax-cycle__day">
                  Day <Count value={s.day} duration={600} /> / {CYCLE_DAYS} active days
                </span>
              </div>
              <Meter value={s.day / CYCLE_DAYS} tone="success" className="ax-meter" />
            </div>

            <div className="ax-ledger">
              <Collapse open={s.credited} reveal="drop">
                <div className="ax-row" data-lead>
                  <span className="ax-row__lines">
                    <span className="ax-row__title">Daily profit credited</span>
                    <span className="ax-row__meta">00:00 UTC</span>
                  </span>
                  <span className="ax-row__amount">+{usd(DAILY)}</span>
                </div>
              </Collapse>
              {[168, 132, 184].map((w, i) => (
                <div key={i} className="ax-row ax-row--filler">
                  <span className="ax-row__lines">
                    <Bar w={w} h={7} r={3.5} tone={2} />
                    <Bar w={64} h={6} r={3} tone={1} />
                  </span>
                  <Bar w={48} h={7} r={3.5} tone={2} />
                </div>
              ))}
            </div>
          </div>
        </Window>
      )}
    </Stage>
  );
}

function Side() {
  return (
    <nav className="ax-side" aria-hidden>
      {[58, 76, 64, 82, 52, 70].map((w, i) => (
        <span key={i} className="ax-nav" data-active={i === 0 || undefined}>
          <Bar w={12} h={12} r={3} tone={i === 0 ? 4 : 2} />
          <Bar w={w} h={6} tone={i === 0 ? 4 : 2} />
        </span>
      ))}
    </nav>
  );
}
