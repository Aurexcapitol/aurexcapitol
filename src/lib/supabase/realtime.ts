"use client";

import type { RealtimeChannel } from "@supabase/supabase-js";
import { createClient } from "./client";

type Client = ReturnType<typeof createClient>;

/**
 * Subscribes only once Realtime carries the user's JWT. On a first page load
 * the browser client has not pushed the session to Realtime yet; a channel
 * joined before that is evaluated as anon, so RLS silently drops every row.
 * Returns an unsubscribe function for useEffect cleanup.
 */
export function subscribeAuthed(build: (supabase: Client) => RealtimeChannel): () => void {
  const supabase = createClient();
  let channel: RealtimeChannel | null = null;
  let cancelled = false;

  void (async () => {
    const { data } = await supabase.auth.getSession();
    if (data.session) await supabase.realtime.setAuth(data.session.access_token);
    if (cancelled) return;
    channel = build(supabase).subscribe();
  })();

  return () => {
    cancelled = true;
    if (channel) void supabase.removeChannel(channel);
  };
}
