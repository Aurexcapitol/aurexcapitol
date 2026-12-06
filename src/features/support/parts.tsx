import { StatusMark, type Tone } from "@/features/settings/parts";
import type { TicketStatus } from "./data";

const STATUS: Record<TicketStatus, { label: string; tone: Tone }> = {
  OPEN: { label: "Waiting for us", tone: "wait" },
  IN_PROGRESS: { label: "In progress", tone: "ok" },
  RESOLVED: { label: "Resolved", tone: "plain" },
  CLOSED: { label: "Closed", tone: "plain" },
};

export function TicketStatusMark({ status }: { status: TicketStatus }) {
  const s = STATUS[status];
  return <StatusMark tone={s.tone}>{s.label}</StatusMark>;
}

export const when = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
});
