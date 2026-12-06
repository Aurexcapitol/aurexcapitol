"use client";

import { Check, Copy, Share2 } from "lucide-react";
import { useState, useSyncExternalStore } from "react";

const noop = () => () => {};
const canShareNow = () => typeof navigator.share === "function";
const canShareOnServer = () => false;

/** Referral link with copy and, where the device supports it, native share. */
export function ShareLink({ link, code }: { link: string; code: string }) {
  const [copied, setCopied] = useState(false);
  const canShare = useSyncExternalStore(noop, canShareNow, canShareOnServer);

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* clipboard blocked: the link is selectable text */
    }
  }

  async function share() {
    try {
      await navigator.share({
        title: "Aurex Capitol",
        text: "Join me on Aurex Capitol. Returns are variable and capital is at risk.",
        url: link,
      });
    } catch {
      /* dismissed */
    }
  }

  return (
    <div>
      <p className="text-ink-3 text-xs">Your link</p>
      <p className="border-rule-strong text-ink mt-2 border px-3 py-3 font-mono text-sm break-all select-all">
        {link}
      </p>

      <div className="mt-4 flex flex-wrap gap-3">
        <button type="button" onClick={copy} className="l-btn l-btn--primary px-4">
          {copied ? (
            <Check aria-hidden className="size-4" />
          ) : (
            <Copy aria-hidden className="size-4" />
          )}
          <span aria-live="polite">{copied ? "Copied" : "Copy link"}</span>
        </button>
        {canShare ? (
          <button type="button" onClick={share} className="l-btn l-btn--secondary px-4">
            <Share2 aria-hidden className="size-4" />
            Share
          </button>
        ) : null}
      </div>

      <p className="text-ink-3 mt-4 max-w-[56ch] text-xs leading-relaxed">
        Your code <span className="text-ink-2 font-mono">{code}</span> is remembered for 30 days
        after someone first opens the link, and applied when they create an account.
      </p>
    </div>
  );
}
