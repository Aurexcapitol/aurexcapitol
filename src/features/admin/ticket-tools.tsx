"use client";

import { useId, useState } from "react";
import { Select, Textarea } from "@/components/ui/field";
import { replyToTicket, setTicketStatus } from "./actions";
import { Spinner, useAdminAction } from "./controls";

const STATUS_LABEL = {
  OPEN: "Open (waiting for us)",
  IN_PROGRESS: "In progress",
  RESOLVED: "Resolved",
  CLOSED: "Closed",
} as const;

export function AdminReply({ ticketId, closed }: { ticketId: string; closed: boolean }) {
  const [body, setBody] = useState("");
  const { pending, run } = useAdminAction();
  const id = useId();

  return (
    <div className="flex flex-col gap-3">
      <label htmlFor={id} className="text-ink text-sm font-medium">
        Reply as Aurex support
      </label>
      <Textarea
        id={id}
        rows={5}
        maxLength={5000}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        aria-describedby={`${id}-hint`}
      />
      <p id={`${id}-hint`} className="text-ink-2 text-xs">
        {closed
          ? "This request is closed. Replying is still possible for staff."
          : "The investor is emailed and notified in the app. An open request moves to In progress."}
      </p>
      <button
        type="button"
        disabled={pending || !body.trim()}
        aria-busy={pending}
        onClick={() =>
          run(
            () => replyToTicket(ticketId, body),
            () => setBody(""),
          )
        }
        className="l-btn l-btn--primary self-start px-6 disabled:opacity-50"
      >
        {pending ? <Spinner /> : null}
        Send reply
      </button>
    </div>
  );
}

export function StatusPicker({
  ticketId,
  status,
}: {
  ticketId: string;
  status: keyof typeof STATUS_LABEL;
}) {
  // Holds the chosen value while the change saves; the page passes
  // key={status}, so a refresh with the saved status resets it.
  const [value, setValue] = useState(status);
  const { pending, run } = useAdminAction();
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-ink-3 t-index">
        Status
      </label>
      <Select
        id={id}
        value={value}
        disabled={pending}
        aria-busy={pending}
        onChange={(e) => {
          const next = e.target.value as keyof typeof STATUS_LABEL;
          setValue(next);
          run(
            () => setTicketStatus(ticketId, next),
            undefined,
            () => setValue(status),
          );
        }}
      >
        {Object.entries(STATUS_LABEL).map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </Select>
    </div>
  );
}
