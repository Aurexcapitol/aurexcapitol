"use client";

import { ErrorView } from "@/components/errors/error-view";

export default function RootError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <main className="aurora text-ink flex min-h-dvh flex-1 items-center px-4 md:px-8">
      <div className="a-ambient" aria-hidden>
        <span />
        <span />
        <span />
        <span />
      </div>
      <ErrorView error={error} retry={retry} boundary="root" home={{ href: "/", label: "Home" }} />
    </main>
  );
}
