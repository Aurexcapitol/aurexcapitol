"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { formatUsd } from "@/lib/utils";

// Projected value over one cycle (dataviz skill):
// - Two series on ONE axis, same unit (USD): the locked principal baseline
//   (flat, quiet gray) and principal + projected accrued profit (--l-series:
//   violet under the aurora theme, emerald elsewhere). The band between
//   them is the accrued profit, a 12% wash of the series colour.
// - Emerald passes the palette validator on both grounds (#10B981 on
//   #090D16 dark, #059669 on #FFFFFF light); the
//   baseline is a neutral reference line, not a categorical series color.
// - Legend + direct end labels, a crosshair that snaps to the day, the same
//   readout on keyboard focus, and a table view, so nothing is hover-gated.
// - Text wears text tokens, never the series color.

type Props = {
  principal: number;
  cumulative: number[]; // index = active day, 0..cycleDays
  cycleDays: number;
};

const H = 232;
const PAD = { top: 20, right: 20, bottom: 30, left: 64 };

export function AccrualChart({ principal, cumulative, cycleDays }: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(320);
  const [day, setDay] = useState<number | null>(null);
  const tableId = useId();

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      if (entry) setWidth(Math.max(280, Math.round(entry.contentRect.width)));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const cycleProfit = cumulative[cycleDays] ?? 0;
  const geo = useMemo(() => {
    const innerW = width - PAD.left - PAD.right;
    const innerH = H - PAD.top - PAD.bottom;
    // The axis starts at the principal: the chart is about the profit band
    // above it, and the baseline is drawn and labelled, never implied.
    const span = niceSpan(cycleProfit > 0 ? cycleProfit * 1.12 : Math.max(principal * 0.05, 1));
    const yMin = principal;
    const yMax = principal + span;
    const x = (d: number) => PAD.left + (d / cycleDays) * innerW;
    const y = (v: number) => PAD.top + innerH - ((v - yMin) / (yMax - yMin)) * innerH;
    const ticks = [yMin, yMin + span / 2, yMax];
    return { innerW, innerH, x, y, ticks };
  }, [width, cycleDays, principal, cycleProfit]);

  const linePts = cumulative.map(
    (c, d) => `${geo.x(d).toFixed(1)},${geo.y(principal + c).toFixed(1)}`,
  );
  const area = `M${geo.x(0)},${geo.y(principal)} L${linePts.join(" L")} L${geo.x(cycleDays)},${geo.y(principal)} Z`;
  const line = `M${linePts.join(" L")}`;
  const baseY = geo.y(principal);
  const endX = geo.x(cycleDays);
  const endY = geo.y(principal + cycleProfit);
  const xTicks = dayTicks(cycleDays);

  const active = day ?? null;
  const readout = active === null ? null : { d: active, profit: cumulative[active] ?? 0 };

  function dayFromPointer(clientX: number) {
    const rect = wrap.current?.getBoundingClientRect();
    if (!rect) return null;
    const rel = (clientX - rect.left - PAD.left) / geo.innerW;
    return Math.min(cycleDays, Math.max(0, Math.round(rel * cycleDays)));
  }

  return (
    <figure className="m-0">
      <figcaption className="sr-only">
        Projected value over a {cycleDays}-day cycle: {formatUsd(principal)} locked principal,
        rising by {formatUsd(cycleProfit)} of projected profit by day {cycleDays}, when it unlocks
        to withdrawable.
      </figcaption>

      <ul className="text-ink-2 mb-3 flex flex-wrap gap-x-5 gap-y-1 text-xs" aria-hidden>
        <li className="flex items-center gap-2">
          <span className="h-0.5 w-4 bg-(--l-series)" />
          Principal + projected profit
        </li>
        <li className="flex items-center gap-2">
          <span className="bg-ink-3 h-0.5 w-4" />
          Locked principal
        </li>
      </ul>

      <div
        ref={wrap}
        className="relative w-full min-w-0 touch-pan-y outline-none"
        tabIndex={0}
        role="group"
        aria-label="Projected accrual chart. Use the left and right arrow keys to read each day."
        onPointerMove={(e) => setDay(dayFromPointer(e.clientX))}
        onPointerDown={(e) => setDay(dayFromPointer(e.clientX))}
        onPointerLeave={(e) => e.pointerType === "mouse" && setDay(null)}
        onFocus={() => setDay((d) => d ?? cycleDays)}
        onBlur={() => setDay(null)}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
            e.preventDefault();
            const step = e.key === "ArrowRight" ? 1 : -1;
            setDay((d) => Math.min(cycleDays, Math.max(0, (d ?? cycleDays) + step)));
          } else if (e.key === "Home") setDay(0);
          else if (e.key === "End") setDay(cycleDays);
        }}
      >
        <svg width={width} height={H} className="block" aria-hidden>
          {/* Recessive hairline grid, solid, one step off the surface */}
          {geo.ticks.map((t) => (
            <g key={t}>
              <line
                x1={PAD.left}
                x2={width - PAD.right}
                y1={geo.y(t)}
                y2={geo.y(t)}
                stroke="var(--l-rule)"
              />
              <text
                x={PAD.left - 10}
                y={geo.y(t)}
                dy="0.32em"
                textAnchor="end"
                className="fill-ink-3 num text-[11px]"
              >
                {compactUsd(t)}
              </text>
            </g>
          ))}
          {xTicks.map((d) => (
            <text
              key={d}
              x={geo.x(d)}
              y={H - 8}
              textAnchor="middle"
              className="fill-ink-3 num text-[11px]"
            >
              {d === 0 ? "Start" : `Day ${d}`}
            </text>
          ))}

          <path d={area} fill="var(--l-series, var(--l-signal-mark))" fillOpacity={0.12} />
          <line
            x1={PAD.left}
            x2={endX}
            y1={baseY}
            y2={baseY}
            stroke="var(--l-ink-3)"
            strokeWidth={2}
            strokeLinecap="round"
          />
          <path
            d={line}
            fill="none"
            stroke="var(--l-series, var(--l-signal-mark))"
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
          />

          {/* Unlock marker: the sweep to withdrawable at cycle end */}
          <line x1={endX} x2={endX} y1={PAD.top - 6} y2={baseY} stroke="var(--l-rule-strong)" />
          <circle
            cx={endX}
            cy={endY}
            r={5}
            fill="var(--l-series, var(--l-signal-mark))"
            stroke="var(--l-paper)"
            strokeWidth={2}
          />

          {readout && (
            <g>
              <line
                x1={geo.x(readout.d)}
                x2={geo.x(readout.d)}
                y1={PAD.top}
                y2={baseY}
                stroke="var(--l-ink-2)"
                strokeOpacity={0.5}
              />
              <circle
                cx={geo.x(readout.d)}
                cy={geo.y(principal + readout.profit)}
                r={4}
                fill="var(--l-series, var(--l-signal-mark))"
                stroke="var(--l-paper)"
                strokeWidth={2}
              />
            </g>
          )}
        </svg>

        <span
          className="text-ink-2 pointer-events-none absolute text-[11px] leading-tight"
          style={{ right: PAD.right + 8, top: Math.max(0, endY - 34) }}
        >
          Unlocks to withdrawable
        </span>

        {readout && (
          <div
            className="border-rule-strong bg-paper pointer-events-none absolute top-0 rounded-xl border px-3 py-2 text-xs shadow-(--a-shadow)"
            style={tooltipPos(geo.x(readout.d), width)}
            role="status"
            aria-live="polite"
          >
            <p className="text-ink-3">
              {readout.d === 0 ? "Cycle start" : `Active day ${readout.d}`}
            </p>
            <p className="mt-1 flex items-center gap-2">
              <span className="h-0.5 w-3 bg-(--l-series)" />
              <span className="text-ink num font-semibold">
                {formatUsd(principal + readout.profit)}
              </span>
            </p>
            <p className="mt-0.5 flex items-center gap-2">
              <span className="h-0.5 w-3" />
              <span className="text-ink-2 num">+{formatUsd(readout.profit)} accrued</span>
            </p>
          </div>
        )}
      </div>

      <details className="faq-item group mt-3">
        <summary className="text-ink-2 hover:text-ink inline-flex min-h-11 cursor-pointer list-none items-center gap-1 text-xs [&::-webkit-details-marker]:hidden">
          View projection as a table
        </summary>
        <div className="border-rule mt-1 max-h-56 overflow-auto rounded-xl border">
          <table id={tableId} className="w-full text-left text-xs">
            <thead className="bg-paper text-ink-3 sticky top-0">
              <tr>
                <th className="px-3 py-2 font-medium">Active day</th>
                <th className="px-3 py-2 text-right font-medium">Accrued profit</th>
                <th className="px-3 py-2 text-right font-medium">Principal + profit</th>
              </tr>
            </thead>
            <tbody className="num">
              {cumulative.slice(1).map((c, i) => (
                <tr key={i} className="border-rule border-t">
                  <td className="text-ink-2 px-3 py-1.5">{i + 1}</td>
                  <td className="text-ink px-3 py-1.5 text-right">{formatUsd(c)}</td>
                  <td className="text-ink px-3 py-1.5 text-right">{formatUsd(principal + c)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}

function tooltipPos(x: number, width: number) {
  const w = 168;
  const left = x + 12 + w > width ? x - 12 - w : x + 12;
  return { left: Math.max(0, left), width: w };
}

function dayTicks(cycleDays: number) {
  if (cycleDays <= 10) return Array.from({ length: cycleDays + 1 }, (_, i) => i);
  const step = cycleDays <= 31 ? 10 : Math.ceil(cycleDays / 4 / 10) * 10;
  const ticks = [0];
  for (let d = step; d < cycleDays; d += step) ticks.push(d);
  ticks.push(cycleDays);
  return ticks.filter((d, i, arr) => i === arr.length - 1 || cycleDays - d >= step / 2);
}

/** Round the axis span up to 1, 2, 2.5 or 5 × 10^n so ticks land on clean numbers. */
function niceSpan(raw: number) {
  const pow = Math.pow(10, Math.floor(Math.log10(raw)));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * pow >= raw) return m * pow;
  return 10 * pow;
}

function compactUsd(n: number) {
  if (n >= 10_000) {
    const k = n / 1000;
    return `$${Number.isInteger(k) ? k : k.toFixed(1)}K`;
  }
  return `$${n.toLocaleString("en-US", { maximumFractionDigits: n < 100 ? 2 : 0 })}`;
}
