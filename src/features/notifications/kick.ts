import "server-only";

import { after } from "next/server";
import { drainOutboxes } from "./outbox";

/**
 * Call from a server action after a change that queued emails or alerts:
 * delivery starts as soon as the response is sent instead of waiting for the
 * background timer. Best effort; the timer picks up anything left behind.
 */
export function kickOutbox() {
  after(() => drainOutboxes());
}
