import "server-only";

import { createClient } from "@/lib/supabase/server";

export type NotificationItem = {
  id: string;
  type: string;
  title: string;
  body: string | null;
  link: string | null;
  createdAt: string;
  read: boolean;
};

export const BELL_LIMIT = 20;

/** Latest notifications and the unread count for the bell (RLS: own rows). */
export async function getBellData(): Promise<{ items: NotificationItem[]; unread: number }> {
  const supabase = await createClient();
  const [list, count] = await Promise.all([
    supabase
      .from("notifications")
      .select("id, type, title, body, link, created_at, read_at")
      .order("created_at", { ascending: false })
      .limit(BELL_LIMIT),
    supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null),
  ]);
  return {
    items: (list.data ?? []).map((n) => ({
      id: n.id,
      type: n.type,
      title: n.title,
      body: n.body,
      link: n.link,
      createdAt: n.created_at,
      read: n.read_at !== null,
    })),
    unread: count.count ?? 0,
  };
}
