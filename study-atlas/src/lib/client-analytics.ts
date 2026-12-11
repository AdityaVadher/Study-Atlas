"use client";

import { track } from "@vercel/analytics";

import { hasOptionalCookieConsent } from "@/components/cookie-consent";

type AnalyticsProperties = Record<string, boolean | number | string | null | undefined>;

export function trackStudyAtlasEvent(name: string, properties: AnalyticsProperties = {}) {
  if (process.env.NODE_ENV !== "production") {
    return;
  }

  if (!hasOptionalCookieConsent()) {
    return;
  }

  track(name, properties);
}
