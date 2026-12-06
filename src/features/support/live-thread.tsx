"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { subscribeAuthed } from "@/lib/supabase/realtime";

/**
 * Keeps a ticket page current: a new message or a status change arrives over
 * Supabase Realtime (RLS-filtered) and the server component re-renders, which
 * also re-signs attachment links. Renders nothing.
 */
export function LiveThread({ ticketId }: { ticketId: string }) {
  const router = useRouter();

  useEffect(
    () =>
      subscribeAuthed((supabase) =>
        supabase
          .channel(`ticket:${ticketId}`)
          .on(
            "postgres_changes",
            {
              event: "INSERT",
              schema: "public",
              table: "ticket_messages",
              filter: `ticket_id=eq.${ticketId}`,
            },
            () => router.refresh(),
          )
          .on(
            "postgres_changes",
            { event: "UPDATE", schema: "public", table: "tickets", filter: `id=eq.${ticketId}` },
            () => router.refresh(),
          ),
      ),
    [ticketId, router],
  );

  return null;
}
