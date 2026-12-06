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
      className="border-rule-strong bg-paper text-ink m-auto w-[calc(100%-2rem)] max-w-lg border p-0 backdrop:bg-black/70 backdrop:backdrop-blur-sm"
    >
      <div className="border-rule flex items-start justify-between gap-4 border-b px-5 py-4">
        <div>
          <h2 id="modal-title" className="text-ink text-base font-semibold">
            {title}
          </h2>
          {description ? <p className="text-ink-2 mt-1 text-sm">{description}</p> : null}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="text-ink-2 hover:bg-rule hover:text-ink -m-2 flex size-11 shrink-0 items-center justify-center"
        >
          <X className="size-4" aria-hidden />
        </button>
      </div>
      <div className="px-5 py-4">{children}</div>
      {footer ? (
        <div className="border-rule flex flex-col-reverse gap-2 border-t px-5 py-4 sm:flex-row sm:justify-end">
          {footer}
        </div>
      ) : null}
    </dialog>
  );
}
