"use client";

import * as Sentry from "@sentry/nextjs";
import { useReportWebVitals } from "next/web-vitals";

const CONSENT_KEY = "study-atlas-cookie-consent";

const poorThresholds: Record<string, number> = {
  CLS: 0.25,
  FCP: 3000,
  FID: 300,
  INP: 500,
  LCP: 4000,
  TTFB: 1800,
};

function canReportVitals() {
  if (process.env.NODE_ENV !== "production") {
    return false;
  }

  try {
    return window.localStorage.getItem(CONSENT_KEY) === "accepted";
  } catch {
    return false;
  }
}

export function WebVitalsReporter() {
  useReportWebVitals((metric) => {
    if (!canReportVitals()) {
      return;
    }

    const threshold = poorThresholds[metric.name];
    if (!threshold || metric.value < threshold) {
      return;
    }

    Sentry.captureMessage(`Poor web vital: ${metric.name}`, {
      level: "warning",
      tags: {
        metric: metric.name,
        rating: metric.rating,
      },
      extra: {
        id: metric.id,
        value: metric.value,
        navigationType: "navigationType" in metric ? metric.navigationType : undefined,
      },
    });
  });

  return null;
}
