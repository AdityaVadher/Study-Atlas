"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";

export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <html lang="en">
      <body>
        <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24, fontFamily: "system-ui, sans-serif" }}>
          <section style={{ maxWidth: 520, textAlign: "center" }}>
            <p style={{ color: "#64748b", fontSize: 12, fontWeight: 800, letterSpacing: "0.24em", textTransform: "uppercase" }}>
              Study Atlas
            </p>
            <h1 style={{ margin: "12px 0", color: "#111827", fontSize: 32 }}>Something went wrong</h1>
            <p style={{ color: "#475569", lineHeight: 1.6 }}>
              The issue has been reported. Refresh the page or return to account access in a new tab.
            </p>
          </section>
        </main>
      </body>
    </html>
  );
}
