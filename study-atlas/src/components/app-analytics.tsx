"use client";

import { Analytics } from "@vercel/analytics/next";
import { useEffect, useState } from "react";

import { CONSENT_EVENT, hasOptionalCookieConsent } from "@/components/cookie-consent";

export function AppAnalytics() {
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    const sync = () => setEnabled(hasOptionalCookieConsent());

    sync();
    window.addEventListener("storage", sync);
    window.addEventListener(CONSENT_EVENT, sync);

    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener(CONSENT_EVENT, sync);
    };
  }, []);

  return enabled ? <Analytics /> : null;
}
