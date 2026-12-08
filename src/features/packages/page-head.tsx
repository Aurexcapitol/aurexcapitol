import type { ReactNode } from "react";

/** Page head used across dashboard pages: eyebrow chip, then title + lede. */
export function PageHead({
  index,
  label,
  title,
  lede,
  back,
}: {
  index: string;
  label: string;
  title: string;
  lede?: ReactNode;
  back?: ReactNode;
}) {
  return (
    <header>
      {back ? <div className="mb-5 text-sm">{back}</div> : null}
      <p className="a-chip">
        <span className="opacity-60">{index}</span>
        {label}
      </p>
      <h1 className="t-section mt-4">{title}</h1>
      {lede ? (
        <p className="text-ink-2 mt-3 max-w-[64ch] text-base leading-relaxed">{lede}</p>
      ) : null}
    </header>
  );
}
