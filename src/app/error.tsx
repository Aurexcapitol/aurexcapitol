"use client";

import { ErrorView } from "@/components/errors/error-view";

export default function RootError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <main className="swiss bg-paper flex min-h-full flex-1 px-4 md:px-8">
      <ErrorView error={error} retry={retry} boundary="root" home={{ href: "/", label: "Home" }} />
    </main>
  );
}
