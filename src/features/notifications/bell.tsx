"use client";

import { Bell } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { subscribeAuthed } from "@/lib/supabase/realtime";
import { cn } from "@/lib/utils";
import { markNotificationsRead } from "./actions";
import type { NotificationItem } from "./data";

const LIMIT = 20;
const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

function ago(iso: string, now: number) {
  const s = Math.round((new Date(iso).getTime() - now) / 1000);
  const abs = Math.abs(s);
  if (abs < 60) return "just now";
  if (abs < 3600) return rtf.format(Math.round(s / 60), "minute");
  if (abs < 86_400) return rtf.format(Math.round(s / 3600), "hour");
  if (abs < 7 * 86_400) return rtf.format(Math.round(s / 86_400), "day");
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

type Row = {
  id: string;
  type: string;
  title: string;
  body: string | null;
  link: string | null;
  created_at: string;
  read_at: string | null;
};

/**
 * In-app bell (spec 2.12): unread count, latest notifications, mark read.
 * New notifications arrive live over Supabase Realtime (RLS: own rows only).
 */
export function NotificationBell({
  userId,
  initial,
  initialUnread,
}: {
  userId: string;
  initial: NotificationItem[];
  initialUnread: number;
}) {
  const [items, setItems] = useState(initial);
  const [unread, setUnread] = useState(initialUnread);
  const [open, setOpen] = useState(false);
  const [now, setNow] = useState(0);
  const wrap = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(
    () =>
      subscribeAuthed((supabase) =>
        supabase.channel(`notifications:${userId}`).on(
          "postgres_changes",
          {
            event: "INSERT",
            schema: "public",
            table: "notifications",
            filter: `user_id=eq.${userId}`,
          },
          (payload) => {
            const n = payload.new as Row;
            setItems((list) =>
              [
                {
                  id: n.id,
                  type: n.type,
                  title: n.title,
                  body: n.body,
                  link: n.link,
                  createdAt: n.created_at,
                  read: false,
                },
                ...list.filter((x) => x.id !== n.id),
              ].slice(0, LIMIT),
            );
            setUnread((u) => u + 1);
          },
        ),
      ),
    [userId],
  );

  useEffect(() => {
    if (!open) return;
    function onPointer(e: PointerEvent) {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    }
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function markAll() {
    setItems((list) => list.map((n) => ({ ...n, read: true })));
    setUnread(0);
    void markNotificationsRead();
  }

  function markOne(n: NotificationItem) {
    if (n.read) return;
    setItems((list) => list.map((x) => (x.id === n.id ? { ...x, read: true } : x)));
    setUnread((u) => Math.max(0, u - 1));
    void markNotificationsRead([n.id]);
  }

  return (
    <div ref={wrap} className="relative">
      <button
        ref={button}
        type="button"
        aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => {
          setNow(Date.now());
          setOpen((o) => !o);
        }}
        className="l-btn l-btn--quiet relative px-3"
      >
        <Bell aria-hidden className="size-4" />
        {unread > 0 ? (
          <span
            aria-hidden
            className="absolute top-1.5 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-(image:--a-grad) px-1 text-[10px] leading-none font-semibold text-white shadow-[0_2px_6px_rgb(124_58_237/0.4)]"
          >
            {unread > 9 ? "9+" : unread}
          </span>
        ) : null}
      </button>

      {open ? (
        <div
          id={panelId}
          role="region"
          aria-label="Notifications"
          className="fixed inset-x-3 top-[4.75rem] z-50 max-h-[70vh] overflow-y-auto rounded-3xl border border-(--a-glass-border) bg-(--a-glass-strong) shadow-(--a-shadow-lg) backdrop-blur-2xl md:absolute md:inset-x-auto md:top-[calc(100%+12px)] md:right-0 md:w-[380px]"
        >
          <div className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-(--a-hairline) bg-(--a-glass-strong) px-5 py-3.5 backdrop-blur-2xl">
            <p className="a-display text-ink text-base font-bold">Notifications</p>
            {unread > 0 ? (
              <button
                type="button"
                onClick={markAll}
                className="text-ink-2 hover:text-ink min-h-8 text-xs underline decoration-1 underline-offset-4"
              >
                Mark all as read
              </button>
            ) : null}
          </div>

          {items.length === 0 ? (
            <p className="text-ink-3 px-4 py-10 text-center text-sm">
              Nothing yet. Deposits, payouts and support replies will show up here.
            </p>
          ) : (
            <ul>
              {items.map((n) => {
                const content = (
                  <>
                    <span
                      aria-hidden
                      className={cn(
                        "mt-1.5 size-2 shrink-0",
                        n.read ? "bg-transparent" : "bg-signal-mark",
                      )}
                    />
                    <span className="min-w-0 flex-1">
                      <span
                        className={cn(
                          "block text-sm",
                          n.read ? "text-ink-2" : "text-ink font-medium",
                        )}
                      >
                        {n.title}
                        {n.read ? null : <span className="sr-only"> (unread)</span>}
                      </span>
                      {n.body ? (
                        <span className="text-ink-2 mt-0.5 line-clamp-2 block text-xs leading-relaxed">
                          {n.body}
                        </span>
                      ) : null}
                      <span className="text-ink-3 mt-1 block text-[11px]">
                        {ago(n.createdAt, now)}
                      </span>
                    </span>
                  </>
                );
                return (
                  <li key={n.id} className="border-rule border-b last:border-b-0">
                    {n.link ? (
                      <Link
                        href={n.link}
                        onClick={() => {
                          markOne(n);
                          setOpen(false);
                        }}
                        className="flex gap-3 px-4 py-3 transition-colors duration-150 hover:bg-[color-mix(in_srgb,var(--l-ink)_5%,transparent)]"
                      >
                        {content}
                      </Link>
                    ) : (
                      <button
                        type="button"
                        onClick={() => markOne(n)}
                        className="flex w-full gap-3 px-4 py-3 text-left transition-colors duration-150 hover:bg-[color-mix(in_srgb,var(--l-ink)_5%,transparent)]"
                      >
                        {content}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}
