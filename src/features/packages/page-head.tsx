import type { ReactNode } from "react";

/** Swiss page head used across dashboard pages: index + label, then title. */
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
    <header className="grid grid-cols-4 gap-x-4 md:grid-cols-12 md:gap-x-6">
      <div className="text-ink-3 t-index col-span-4 flex flex-col gap-4 md:col-span-3 md:pt-3">
        <p>
          <span className="text-ink">{index}</span>
          <span className="ml-3">{label}</span>
        </p>
        {back}
      </div>
      <div className="col-span-4 mt-4 md:col-span-9 md:mt-0">
        <h1 className="t-section">{title}</h1>
        {lede ? (
          <p className="text-ink-2 mt-3 max-w-[60ch] text-base leading-relaxed">{lede}</p>
        ) : null}
      </div>
    </header>
  );
}
