"use client";

import { Ellipsis, PanelLeftClose, PanelLeftOpen, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, useSyncExternalStore, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { isActive, NAV, type ShellVariant } from "./nav-config";
import { BrandMark } from "@/components/brand/brand-mark";

// Sidebar collapse is a per-device convenience kept in localStorage. The
// in-memory fallback keeps the toggle working when storage is blocked.
const COLLAPSE_KEY = "aurex.sidebar.collapsed";
const COLLAPSE_EVENT = "aurex:sidebar";
let collapsedMemory = false;

function readCollapsed() {
  try {
    const stored = localStorage.getItem(COLLAPSE_KEY);
    return stored === null ? collapsedMemory : stored === "1";
  } catch {
    return collapsedMemory;
  }
}

function writeCollapsed(value: boolean) {
  collapsedMemory = value;
  try {
    localStorage.setItem(COLLAPSE_KEY, value ? "1" : "0");
  } catch {
    // Storage blocked (private mode): memory fallback still applies.
  }
  window.dispatchEvent(new Event(COLLAPSE_EVENT));
}

function subscribeCollapsed(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(COLLAPSE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(COLLAPSE_EVENT, onChange);
  };
}

/**
 * Portal frame in the Swiss grid language (same tokens as the landing page,
 * light + dark). Spec 2.1 layout:
 *  - <768px: top bar, fixed bottom nav, "More" bottom sheet.
 *  - ≥768px: persistent, collapsible left sidebar.
 * Wayfinding is typographic: the current page is ink with a 2px rule; the
 * rest are ink-2. No fills, no rounded pills.
 */
export function AppShell({
  variant,
  topBarEnd,
  banner,
  children,
}: {
  variant: ShellVariant;
  /** Right side of the top bar (theme, notifications, account). */
  topBarEnd?: ReactNode;
  /** Full-width strip under the top bar (e.g. trading status). */
  banner?: ReactNode;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const items = NAV[variant];
  const primary = items.filter((i) => i.primary);
  const overflow = items.filter((i) => !i.primary);
  const sheet = useRef<HTMLDialogElement>(null);

  const collapsed = useSyncExternalStore(subscribeCollapsed, readCollapsed, () => false);
  const overflowActive = overflow.some((i) => isActive(pathname, i));
  const home = variant === "admin" ? "/admin" : "/dashboard";
  const close = () => sheet.current?.close();

  return (
    <div className="swiss bg-paper text-ink flex min-h-dvh">
      {/* Desktop sidebar */}
      <aside
        className={cn(
          "border-rule sticky top-0 hidden h-dvh shrink-0 flex-col border-r transition-[width] duration-200 md:flex",
          collapsed ? "w-[4.5rem]" : "w-60",
        )}
      >
        <div className="border-rule flex h-16 items-center border-b px-5">
          <Link href={home} className="text-ink flex min-w-0 items-center gap-2.5">
            {collapsed ? (
              <>
                <BrandMark className="size-6 shrink-0" />
                <span className="sr-only">Aurex Capitol, home</span>
              </>
            ) : (
              <>
                <BrandMark className="size-5 shrink-0" />
                <span className="text-ink truncate text-lg font-medium tracking-[-0.02em]">
                  Aurex Capitol
                </span>
                {variant === "admin" ? <span className="text-caution t-index">Admin</span> : null}
                <span className="sr-only">, home</span>
              </>
            )}
          </Link>
        </div>

        <nav aria-label="Main" className="flex-1 overflow-y-auto py-4">
          <ul>
            {items.map((item, i) => {
              const active = isActive(pathname, item);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    title={collapsed ? item.label : undefined}
                    className={cn(
                      "relative flex min-h-11 items-center gap-3 px-5 text-sm transition-colors duration-150",
                      active ? "text-ink font-medium" : "text-ink-2 hover:text-ink",
                      collapsed && "justify-center px-0",
                    )}
                  >
                    {active ? (
                      <span aria-hidden className="bg-ink absolute inset-y-2 left-0 w-0.5" />
                    ) : null}
                    {collapsed ? (
                      <item.icon aria-hidden className="size-[1.125rem] shrink-0" />
                    ) : (
                      <>
                        <span className="text-ink-3 t-index w-5">
                          {String(i + 1).padStart(2, "0")}
                        </span>
                        <span className="truncate">{item.label}</span>
                      </>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="border-rule border-t">
          <button
            type="button"
            onClick={() => writeCollapsed(!collapsed)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className={cn(
              "text-ink-3 hover:text-ink flex min-h-12 w-full items-center gap-3 px-5 text-sm transition-colors duration-150",
              collapsed && "justify-center px-0",
            )}
          >
            {collapsed ? (
              <PanelLeftOpen aria-hidden className="size-[1.125rem]" />
            ) : (
              <>
                <PanelLeftClose aria-hidden className="size-4" />
                <span>Collapse</span>
              </>
            )}
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar */}
        <header className="border-rule bg-paper sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b px-4 md:h-16 md:px-8">
          <Link href={home} className="text-ink flex items-center gap-2 md:hidden">
            <BrandMark className="size-5 shrink-0" />
            <span className="text-base font-medium tracking-[-0.02em]">Aurex Capitol</span>
            <span className="sr-only">, home</span>
          </Link>
          <div className="hidden md:block" />
          <div className="flex items-center gap-1">{topBarEnd}</div>
        </header>

        {banner}

        <main className="pb-bottom-nav flex-1 px-4 pt-8 md:px-8 md:pt-12 md:pb-16">
          <div className="mx-auto w-full max-w-[1184px]">{children}</div>
        </main>
      </div>

      {/* Mobile bottom nav */}
      <nav
        aria-label="Main"
        className="border-rule bg-paper fixed inset-x-0 bottom-0 z-40 border-t pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        <ul className="grid grid-cols-5">
          {primary.map((item) => {
            const active = isActive(pathname, item);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "relative flex min-h-14 flex-col items-center justify-center gap-1 text-[0.6875rem]",
                    active ? "text-ink font-medium" : "text-ink-3",
                  )}
                >
                  {active ? (
                    <span aria-hidden className="bg-ink absolute inset-x-4 top-0 h-0.5" />
                  ) : null}
                  <item.icon aria-hidden className="size-5" strokeWidth={1.75} />
                  {item.label}
                </Link>
              </li>
            );
          })}
          <li>
            <button
              type="button"
              onClick={() => sheet.current?.showModal()}
              aria-haspopup="dialog"
              className={cn(
                "relative flex min-h-14 w-full flex-col items-center justify-center gap-1 text-[0.6875rem]",
                overflowActive ? "text-ink font-medium" : "text-ink-3",
              )}
            >
              {overflowActive ? (
                <span aria-hidden className="bg-ink absolute inset-x-4 top-0 h-0.5" />
              ) : null}
              <Ellipsis aria-hidden className="size-5" strokeWidth={1.75} />
              More
            </button>
          </li>
        </ul>
      </nav>

      {/* Mobile "More" sheet: native <dialog> for focus trap and Esc */}
      <dialog
        ref={sheet}
        className="nav-sheet md:hidden"
        aria-label="More"
        onClick={(e) => e.target === e.currentTarget && close()}
      >
        <div className="border-rule flex h-14 items-center justify-between border-b px-4">
          <span className="text-ink text-base font-medium">More</span>
          <button
            type="button"
            onClick={close}
            className="l-btn l-btn--quiet px-3"
            aria-label="Close"
          >
            <X className="size-5" aria-hidden />
          </button>
        </div>
        <ul className="pb-[calc(1rem+env(safe-area-inset-bottom))]">
          {overflow.map((item) => {
            const active = isActive(pathname, item);
            return (
              <li key={item.href} className="border-rule border-b">
                <Link
                  href={item.href}
                  onClick={close}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex min-h-14 items-center gap-4 px-4 text-base",
                    active ? "text-ink font-medium" : "text-ink-2",
                  )}
                >
                  <item.icon aria-hidden className="size-5" strokeWidth={1.75} />
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </dialog>
    </div>
  );
}
