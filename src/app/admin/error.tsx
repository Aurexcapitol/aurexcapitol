"use client";

import { ErrorView } from "@/components/errors/error-view";

// Inside the admin shell. The server side is already logged and alerted.
export default function AdminError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <ErrorView
      error={error}
      retry={retry}
      boundary="admin"
      home={{ href: "/admin/activity?view=alerts", label: "System alerts" }}
    />
  );
}
