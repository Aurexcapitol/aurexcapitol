"use client";

import { Download } from "lucide-react";
import { useEffect, useState } from "react";
import { Modal } from "@/components/ui/modal";

type InstallEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

const DISMISSED_KEY = "aurex.install-dismissed";

/**
 * A quiet "Install" button in the top bar, never a pop-up (spec 2.1).
 * Chromium browsers get the native prompt; iOS Safari, which has no prompt
 * API, gets the Add to Home Screen steps. Hidden once installed or dismissed.
 */
export function InstallButton() {
  const [mode, setMode] = useState<"none" | "native" | "ios">("none");
  const [deferred, setDeferred] = useState<InstallEvent | null>(null);
  const [help, setHelp] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    let dismissed = false;
    try {
      dismissed = localStorage.getItem(DISMISSED_KEY) === "1";
    } catch {}
    if (standalone || dismissed) return;

    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferred(e as InstallEvent);
      setMode("native");
    };
    const onInstalled = () => setMode("none");
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);

    const ua = navigator.userAgent;
    const ios =
      /iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
    const safari = /safari/i.test(ua) && !/crios|fxios|edgios/i.test(ua);
    // Deferred so the first paint never shows a button that may vanish.
    const t = ios && safari ? window.setTimeout(() => setMode("ios"), 0) : undefined;

    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
      if (t) window.clearTimeout(t);
    };
  }, []);

  if (mode === "none") return null;

  const dismiss = () => {
    try {
      localStorage.setItem(DISMISSED_KEY, "1");
    } catch {}
    setHelp(false);
    setMode("none");
  };

  return (
    <>
      <button
        type="button"
        className="l-btn l-btn--quiet gap-2 px-3"
        onClick={async () => {
          if (mode === "ios" || !deferred) return setHelp(true);
          await deferred.prompt();
          const { outcome } = await deferred.userChoice;
          setDeferred(null);
          if (outcome === "accepted") setMode("none");
        }}
      >
        <Download aria-hidden className="size-4" />
        <span className="hidden sm:inline">Install app</span>
        <span className="sr-only sm:hidden">Install app</span>
      </button>
      <Modal
        open={help}
        onClose={() => setHelp(false)}
        title="Add to your Home Screen"
        description="Opens full-screen like an app. Balances still load live every time."
        footer={
          <>
            <button type="button" className="l-btn l-btn--quiet" onClick={dismiss}>
              Don&apos;t show again
            </button>
            <button type="button" className="l-btn l-btn--primary" onClick={() => setHelp(false)}>
              Done
            </button>
          </>
        }
      >
        <ol className="text-ink-2 list-decimal space-y-2 pl-5 text-sm">
          <li>
            Tap the <span className="text-ink font-medium">Share</span> button in Safari&apos;s
            toolbar.
          </li>
          <li>
            Choose <span className="text-ink font-medium">Add to Home Screen</span>.
          </li>
          <li>
            Tap <span className="text-ink font-medium">Add</span>.
          </li>
        </ol>
      </Modal>
    </>
  );
}
