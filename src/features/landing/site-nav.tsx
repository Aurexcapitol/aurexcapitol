"use client";

import Link from "next/link";
import { Menu, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { BrandMark } from "@/components/brand/brand-mark";

export const SECTIONS = [
  { id: "strategy", label: "Strategy" },
  { id: "how-it-works", label: "How it works" },
  { id: "estimator", label: "Estimator" },
  { id: "tiers", label: "Tiers" },
  { id: "faq", label: "FAQ" },
] as const;

// Solid bar on the 12-column grid, a hairline underneath. The section in
// view is marked (wayfinding). Mobile: a bottom sheet on a native <dialog>.
export function SiteNav() {
  const sheet = useRef<HTMLDialogElement>(null);
  const [current, setCurrent] = useState<string | null>(null);

  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setCurrent(e.target.id);
      },
      { rootMargin: "-45% 0px -50% 0px" },
    );
    for (const s of SECTIONS) {
      const el = document.getElementById(s.id);
      if (el) io.observe(el);
    }
    return () => io.disconnect();
  }, []);

  const close = () => sheet.current?.close();

  return (
    <header className="border-rule bg-paper sticky top-0 z-40 border-b">
      <nav
        aria-label="Primary"
        className="mx-auto grid h-16 max-w-[1248px] grid-cols-12 items-center gap-x-6 px-6"
      >
        <Link
          href="/"
          className="text-ink col-span-6 flex items-center gap-2.5 text-lg font-medium tracking-[-0.02em] md:col-span-3"
        >
          <BrandMark className="size-5 shrink-0" />
          Aurex Capitol
        </Link>

        <ul className="col-span-6 hidden items-center gap-6 md:flex">
          {SECTIONS.map((s) => (
            <li key={s.id}>
              <a
                href={`#${s.id}`}
                aria-current={current === s.id ? "location" : undefined}
                className={cn(
                  "l-link flex min-h-11 items-center text-sm transition-colors duration-150",
                  current === s.id
                    ? "text-ink underline decoration-1 underline-offset-[6px]"
                    : "text-ink-2",
                )}
              >
                {s.label}
              </a>
            </li>
          ))}
        </ul>

        <div className="col-span-6 flex items-center justify-end gap-1 md:col-span-3">
          <ThemeToggle className="l-btn l-btn--quiet px-3" />
          <Link href="/login" className="l-btn l-btn--quiet hidden px-3 sm:inline-flex">
            Log in
          </Link>
          <Link href="/signup" className="l-btn l-btn--primary hidden sm:inline-flex">
            Open an account
          </Link>
          <button
            type="button"
            onClick={() => sheet.current?.showModal()}
            className="l-btn l-btn--quiet px-3 md:hidden"
            aria-label="Open menu"
            aria-haspopup="dialog"
          >
            <Menu className="size-5" aria-hidden />
          </button>
        </div>
      </nav>

      <dialog
        ref={sheet}
        className="nav-sheet"
        aria-label="Menu"
        onClick={(e) => e.target === e.currentTarget && close()}
      >
        <div className="border-rule flex h-16 items-center justify-between border-b px-6">
          <span className="text-ink flex items-center gap-2.5 text-lg font-medium tracking-[-0.02em]">
            <BrandMark className="size-5 shrink-0" />
            Aurex Capitol
          </span>
          <button
            type="button"
            onClick={close}
            className="l-btn l-btn--quiet px-3"
            aria-label="Close menu"
          >
            <X className="size-5" aria-hidden />
          </button>
        </div>
        <ul>
          {SECTIONS.map((s, i) => (
            <li key={s.id} className="border-rule border-b">
              <a
                href={`#${s.id}`}
                onClick={close}
                className="text-ink flex min-h-14 items-center gap-4 px-6 text-lg"
              >
                <span className="text-ink-3 t-index w-6">{String(i + 1).padStart(2, "0")}</span>
                {s.label}
              </a>
            </li>
          ))}
        </ul>
        <div className="grid grid-cols-2 gap-3 px-6 pt-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
          <Link href="/login" onClick={close} className="l-btn l-btn--secondary">
            Log in
          </Link>
          <Link href="/signup" onClick={close} className="l-btn l-btn--primary">
            Open an account
          </Link>
        </div>
      </dialog>
    </header>
  );
}
