"use client";

import { X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";

/**
 * Accessible modal built on the native <dialog> element: focus trapping,
 * Escape to close and inert background come from the browser.
 */
export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      aria-labelledby="modal-title"
      className="text-ink m-auto w-[calc(100%-2rem)] max-w-lg overflow-hidden rounded-[28px] border border-[color:var(--a-glass-border,var(--l-rule-strong))] bg-[color:var(--a-glass-strong,var(--l-paper))] p-0 shadow-(--a-shadow-lg) backdrop-blur-2xl backdrop:bg-[rgb(10_9_19/0.5)] backdrop:backdrop-blur-sm"
    >
      <div className="flex items-start justify-between gap-4 border-b border-[color:var(--a-hairline,var(--l-rule))] px-6 pt-5 pb-4">
        <div>
          <h2 id="modal-title" className="a-display text-ink text-lg font-bold">
            {title}
          </h2>
          {description ? <p className="text-ink-2 mt-1 text-sm">{description}</p> : null}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="text-ink-2 hover:text-ink -m-2 flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-[color:var(--a-tint,var(--l-rule))]"
        >
          <X className="size-4" aria-hidden />
        </button>
      </div>
      <div className="px-6 py-5">{children}</div>
      {footer ? (
        <div className="flex flex-col-reverse gap-2 border-t border-[color:var(--a-hairline,var(--l-rule))] px-6 py-4 sm:flex-row sm:justify-end">
          {footer}
        </div>
      ) : null}
    </dialog>
  );
}
