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
 * Portal frame in the Aurora language (same tokens as the landing page,
 * light + dark). Spec 2.1 layout:
 *  - <768px: floating top bar, floating glass tab bar, "More" bottom sheet.
 *  - ≥768px: a floating, collapsible glass sidebar.
 * The current page is marked by a gradient-tinted pill with a gradient
 * edge, never by colour alone (aria-current + weight).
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
  const current = items.find((i) => isActive(pathname, i));
  const home = variant === "admin" ? "/admin" : "/dashboard";
  const close = () => sheet.current?.close();

  return (
    <div className="aurora aurora-portal text-ink flex min-h-dvh overflow-x-clip">
      <div className="a-ambient" aria-hidden>
        <span />
        <span />
        <span />
        <span />
      </div>

      {/* Desktop sidebar */}
      <aside
        className={cn(
          "sticky top-0 hidden h-dvh shrink-0 p-3 pr-0 transition-[width] duration-200 md:block",
          collapsed ? "w-[5.25rem]" : "w-[16.5rem]",
        )}
      >
        <div className="a-side a-glass-strong flex h-full flex-col overflow-hidden">
          <div
            className={cn("flex h-[4.25rem] items-center", collapsed ? "justify-center" : "px-4")}
          >
            <Link href={home} className="text-ink flex min-w-0 items-center gap-2.5">
              <span className="a-logo">
                <BrandMark className="size-[18px]" />
              </span>
              {collapsed ? (
                <span className="sr-only">Aurex Capitol, home</span>
              ) : (
                <>
                  <span className="a-display truncate text-[1.0625rem] font-bold tracking-[-0.02em]">
                    Aurex Capitol
                  </span>
                  <span className="sr-only">, home</span>
                </>
              )}
            </Link>
          </div>
          {variant === "admin" && !collapsed ? (
            <p className="px-4 pb-2">
              <span className="a-chip px-2.5 py-0.5 text-[0.625rem]">Admin console</span>
            </p>
          ) : null}

          <nav aria-label="Main" className="flex-1 overflow-y-auto px-3 py-3">
            <ul className="grid gap-1">
              {items.map((item) => {
                const active = isActive(pathname, item);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      title={collapsed ? item.label : undefined}
                      className={cn("a-side-link", collapsed && "justify-center px-0")}
                    >
                      <item.icon aria-hidden className="size-[1.125rem]" />
                      {collapsed ? (
                        <span className="sr-only">{item.label}</span>
                      ) : (
                        <span className="truncate">{item.label}</span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>

          <div className="border-t border-(--a-hairline) p-3">
            <button
              type="button"
              onClick={() => writeCollapsed(!collapsed)}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              className={cn("a-side-link w-full", collapsed && "justify-center px-0")}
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
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar */}
        <header className="sticky top-0 z-30 px-3 pt-3 md:px-4">
          <div className="a-glass-strong flex h-14 items-center justify-between gap-3 rounded-[20px] pr-2 pl-3 md:h-[3.75rem] md:pl-5">
            <Link href={home} className="text-ink flex items-center gap-2 md:hidden">
              <span className="a-logo size-8 rounded-[10px]">
                <BrandMark className="size-4" />
              </span>
              <span className="a-display text-base font-bold tracking-[-0.02em] max-[419px]:sr-only">
                Aurex Capitol
              </span>
              <span className="sr-only">, home</span>
            </Link>
            <p className="a-display text-ink hidden truncate text-base font-bold md:block">
              {current?.label ?? (variant === "admin" ? "Admin" : "Dashboard")}
            </p>
            <div className="flex items-center gap-1">{topBarEnd}</div>
          </div>
          {banner ? <div className="mt-2">{banner}</div> : null}
        </header>

        <main className="pb-bottom-nav flex-1 px-4 pt-8 md:px-8 md:pt-10 md:pb-16">
          <div className="mx-auto w-full max-w-[1184px]">{children}</div>
        </main>
      </div>

      {/* Mobile tab bar */}
      <nav
        aria-label="Main"
        className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 md:hidden"
      >
        <ul className="a-tabbar a-glass-strong grid grid-cols-5 px-1">
          {primary.map((item) => {
            const active = isActive(pathname, item);
            return (
              <li key={item.href}>
                <Link href={item.href} aria-current={active ? "page" : undefined} className="a-tab">
                  <item.icon aria-hidden className="size-5" strokeWidth={1.75} />
                  <span>{item.label}</span>
                </Link>
              </li>
            );
          })}
          <li>
            <button
              type="button"
              onClick={() => sheet.current?.showModal()}
              aria-haspopup="dialog"
              data-active={overflowActive || undefined}
              className="a-tab"
            >
              <Ellipsis aria-hidden className="size-5" strokeWidth={1.75} />
              <span>More</span>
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
        <div className="flex h-16 items-center justify-between px-5 pt-1">
          <span className="a-display text-ink text-lg font-bold">More</span>
          <button
            type="button"
            onClick={close}
            className="l-btn l-btn--quiet px-3"
            aria-label="Close"
          >
            <X className="size-5" aria-hidden />
          </button>
        </div>
        <ul className="grid gap-1 px-3 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          {overflow.map((item) => {
            const active = isActive(pathname, item);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={close}
                  aria-current={active ? "page" : undefined}
                  className="a-side-link min-h-14 text-base"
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
