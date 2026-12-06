"use client";

import { useEffect } from "react";
import { reportClientError } from "@/components/errors/error-view";

// Replaces the root layout when it fails, so it carries its own minimal styles.
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    reportClientError(error, "global");
  }, [error]);

  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "grid",
          placeItems: "center",
          background: "#090D16",
          color: "#F5F7FA",
          font: "16px/1.5 system-ui, sans-serif",
          padding: 24,
        }}
      >
        <title>Something went wrong</title>
        <main style={{ maxWidth: "28rem" }}>
          <h1 style={{ fontSize: "2rem", margin: "0 0 .5rem", letterSpacing: "-0.02em" }}>
            Something went wrong.
          </h1>
          <p style={{ color: "#9AA4B2", margin: "0 0 1.5rem" }}>
            Nothing was changed on your account. Try again in a moment.
          </p>
          <button
            type="button"
            onClick={() => retry()}
            style={{
              minHeight: 44,
              padding: "0 1.25rem",
              border: 0,
              background: "#F5F7FA",
              color: "#090D16",
              font: "inherit",
              fontWeight: 500,
              cursor: "pointer",
            }}
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
