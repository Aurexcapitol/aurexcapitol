"use client";

import { Loader2 } from "lucide-react";
import { useState, useTransition } from "react";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import { runProfitsFor, setMultiplier, setProfitsPaused, type AdminResult } from "./actions";

export function useAdminAction() {
  const toast = useToast();
  const [pending, start] = useTransition();
  function run(
    fn: () => Promise<AdminResult>,
    onOk?: () => void,
    onFail?: () => void,
    /** Skip the success toast when the caller shows its own confirmation. */
    opts?: { quietSuccess?: boolean },
  ) {
    start(async () => {
      const r = await fn();
      if (r.ok) {
        if (!opts?.quietSuccess) toast.success(r.message);
        onOk?.();
      } else {
        toast.error(r.message);
        onFail?.();
      }
    });
  }
  return { pending, run };
}

export function Spinner() {
  return <Loader2 aria-hidden className="size-4 animate-spin" />;
}

/** Master switch (spec 2.4/2.5): no profit credited and cycle timers frozen. */
export function PauseControl({ paused }: { paused: boolean }) {
  const [open, setOpen] = useState(false);
  const { pending, run } = useAdminAction();

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <span
          aria-hidden
          className={cn("size-2.5 shrink-0", paused ? "bg-caution" : "bg-signal-mark")}
        />
        <p className="text-ink text-base font-medium">
          {paused ? "Daily profits are paused" : "Daily profits are running"}
        </p>
      </div>
      <p className="text-ink-2 text-sm leading-relaxed">
        {paused
          ? "No profit is credited and every cycle timer is frozen until you resume. Investors see a paused banner."
          : "Every active investment is credited at 00:00 UTC. Pausing freezes cycle timers so no one loses active days."}
      </p>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn("l-btn self-start", paused ? "l-btn--primary" : "l-btn--secondary")}
      >
        {paused ? "Resume daily profits" : "Pause all daily profits"}
      </button>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={paused ? "Resume daily profits?" : "Pause all daily profits?"}
        description={
          paused
            ? "The next 00:00 UTC run credits profit again and cycle timers restart."
            : "From the next 00:00 UTC run, no investor is credited and no cycle day is counted until you resume. The pause stays on until you turn it off."
        }
        footer={
          <>
            <button type="button" onClick={() => setOpen(false)} className="l-btn l-btn--quiet">
              Cancel
            </button>
            <button
              type="button"
              disabled={pending}
              aria-busy={pending}
              onClick={() =>
                run(
                  () => setProfitsPaused(!paused),
                  () => setOpen(false),
                )
              }
              className="l-btn l-btn--primary disabled:opacity-60"
            >
              {pending ? <Spinner /> : null}
              {paused ? "Resume" : "Pause profits"}
            </button>
          </>
        }
      >
        <p className="text-ink-2 text-sm leading-relaxed">
          This is recorded in the admin audit log with your name.
        </p>
      </Modal>
    </div>
  );
}

/** Global market multiplier 0.00x–2.00x, applied from the next run. */
export function MultiplierControl({ value }: { value: number }) {
  const [draft, setDraft] = useState(value);
  const { pending, run } = useAdminAction();
  const changed = Math.abs(draft - value) >= 0.005;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-4">
        <label htmlFor="multiplier" className="text-ink text-base font-medium">
          Market multiplier
        </label>
        <output
          htmlFor="multiplier"
          className="text-ink text-[1.75rem] leading-none font-medium tracking-[-0.03em] tabular-nums"
        >
          {draft.toFixed(2)}x
        </output>
      </div>
      <input
        id="multiplier"
        type="range"
        min={0}
        max={2}
        step={0.05}
        value={draft}
        onChange={(e) => setDraft(Number(e.target.value))}
        aria-describedby="multiplier-hint"
        className="a-range"
        style={{ ["--fill" as string]: `${(draft / 2) * 100}%` }}
      />
      <div className="text-ink-3 flex justify-between text-xs tabular-nums">
        <span>0.00x</span>
        <span>1.00x baseline</span>
        <span>2.00x</span>
      </div>
      <p id="multiplier-hint" className="text-ink-2 text-sm leading-relaxed">
        Scales every tier&apos;s daily target. Applies from the next 00:00 UTC run; past credits do
        not change.
      </p>
      <div className="flex gap-2">
        <button
          type="button"
          disabled={!changed || pending}
          aria-busy={pending}
          onClick={() => run(() => setMultiplier(draft.toFixed(2)))}
          className="l-btn l-btn--primary disabled:opacity-50"
        >
          {pending ? <Spinner /> : null}
          Apply {draft.toFixed(2)}x
        </button>
        {changed ? (
          <button type="button" onClick={() => setDraft(value)} className="l-btn l-btn--quiet">
            Reset
          </button>
        ) : null}
      </div>
    </div>
  );
}

/** Manual run for a missing date, or retry for a FAILED one (spec 2.13). */
export function RunNow({ date, retry }: { date: string; retry: boolean }) {
  const [open, setOpen] = useState(false);
  const { pending, run } = useAdminAction();
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn("l-btn", retry ? "l-btn--primary" : "l-btn--secondary")}
      >
        {retry ? `Retry ${date}` : `Run ${date} now`}
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={retry ? `Retry the ${date} run?` : `Run ${date} now?`}
        description="Credits one day of profit and referral commission, ends any completed cycles and matures exits whose notice has passed. A date can only ever complete once."
        footer={
          <>
            <button type="button" onClick={() => setOpen(false)} className="l-btn l-btn--quiet">
              Cancel
            </button>
            <button
              type="button"
              disabled={pending}
              aria-busy={pending}
              onClick={() =>
                run(
                  () => runProfitsFor(date),
                  () => setOpen(false),
                )
              }
              className="l-btn l-btn--primary disabled:opacity-50"
            >
              {pending ? <Spinner /> : null}
              {retry ? "Retry run" : "Run now"}
            </button>
          </>
        }
      >
        <p className="text-ink-2 text-sm">
          It uses the current pause setting and multiplier. Investors are notified about completed
          cycles and matured exits.
        </p>
      </Modal>
    </>
  );
}
