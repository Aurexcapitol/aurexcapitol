"use client";

import { ErrorView } from "@/components/errors/error-view";

// Inside the investor shell, so navigation stays usable.
export default function DashboardError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <ErrorView
      error={error}
      retry={retry}
      boundary="dashboard"
      home={{ href: "/dashboard/support", label: "Contact support" }}
    />
  );
}
