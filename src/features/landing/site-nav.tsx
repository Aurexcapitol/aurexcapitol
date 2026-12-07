"use client";

import Link from "next/link";
import { Menu, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { BrandMark } from "@/components/brand/brand-mark";

export const SECTIONS = [
  { id: "strategy", label: "Strategy" },
  { id: "how-it-works", label: "How it works" },
  { id: "estimator", label: "Estimator" },
  { id: "tiers", label: "Tiers" },
  { id: "faq", label: "FAQ" },
] as const;

export function Logo({ className }: { className?: string }) {
  return (
    <span className={className}>
      <span className="a-logo">
        <BrandMark className="size-[18px]" />
      </span>
      <span className="a-display text-ink text-lg font-bold tracking-[-0.02em]">Aurex Capitol</span>
    </span>
  );
}

// Floating glass pill. The section in view is marked (wayfinding).
// Mobile: a bottom sheet on a native <dialog>.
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
    <header>
      <nav
        aria-label="Primary"
        className="a-nav a-glass-strong flex h-16 items-center justify-between gap-4 pr-2 pl-4 md:pr-2.5 md:pl-5"
      >
        <Link href="/" aria-label="Aurex Capitol home">
          <Logo className="flex items-center gap-2.5" />
        </Link>

        <ul className="hidden items-center gap-7 lg:flex">
          {SECTIONS.map((s) => (
            <li key={s.id}>
              <a
                href={`#${s.id}`}
                aria-current={current === s.id ? "location" : undefined}
                className="a-nav-link"
              >
                {s.label}
              </a>
            </li>
          ))}
        </ul>

        <div className="flex items-center gap-1.5">
          <ThemeToggle className="a-btn a-btn--quiet a-btn--icon" />
          <Link href="/login" className="a-btn a-btn--ghost hidden sm:inline-flex">
            Log in
          </Link>
          <Link href="/signup" className="a-btn a-btn--primary hidden sm:inline-flex">
            Open an account
          </Link>
          <button
            type="button"
            onClick={() => sheet.current?.showModal()}
            className="a-btn a-btn--quiet a-btn--icon lg:hidden"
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
        <div className="flex h-18 items-center justify-between px-6 pt-2">
          <Logo className="flex items-center gap-2.5" />
          <button
            type="button"
            onClick={close}
            className="a-btn a-btn--quiet a-btn--icon"
            aria-label="Close menu"
          >
            <X className="size-5" aria-hidden />
          </button>
        </div>
        <ul className="px-3">
          {SECTIONS.map((s, i) => (
            <li key={s.id}>
              <a
                href={`#${s.id}`}
                onClick={close}
                className="text-ink flex min-h-14 items-center gap-4 rounded-2xl px-3 text-lg font-medium"
              >
                <span className="a-grad-text a-display w-7 text-sm font-bold">
                  {String(i + 1).padStart(2, "0")}
                </span>
                {s.label}
              </a>
            </li>
          ))}
        </ul>
        <div className="grid grid-cols-2 gap-3 px-6 pt-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
          <Link href="/login" onClick={close} className="a-btn a-btn--ghost">
            Log in
          </Link>
          <Link href="/signup" onClick={close} className="a-btn a-btn--primary">
            Open an account
          </Link>
        </div>
      </dialog>
    </header>
  );
}
