import type { Metadata } from "next";
import { headers } from "next/headers";
import "./globals.css";
import "@/components/study-canvas.css";
import "@/components/folio-navigation.css";
import "@/components/folio-planning.css";

import { FocusSync } from "@/components/focus-sync";
import { AppAnalytics } from "@/components/app-analytics";
import { CookieConsent } from "@/components/cookie-consent";
import { WebVitalsReporter } from "@/components/web-vitals-reporter";
import { absoluteUrl, siteUrl } from "@/lib/site";
import { isFolioPreview } from "@/lib/folio-preview";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  applicationName: "Study Atlas",
  title: {
    default: "Study Atlas",
    template: "%s | Study Atlas",
  },
  description:
    "A personal study workspace for textbooks, past papers, flashcards, notes, summaries, and revision scheduling.",
  keywords: ["study planner", "flashcards", "revision", "notes", "study tracker"],
  authors: [{ name: "Study Atlas" }],
  creator: "Study Atlas",
  publisher: "Study Atlas",
  manifest: "/manifest.webmanifest",
  alternates: {
    canonical: absoluteUrl("/account"),
  },
  openGraph: {
    type: "website",
    url: absoluteUrl("/account"),
    title: "Study Atlas",
    description:
      "A personal study workspace for textbooks, past papers, flashcards, notes, summaries, and revision scheduling.",
    siteName: "Study Atlas",
    images: [
      {
        url: absoluteUrl("/opengraph-image"),
        width: 1200,
        height: 630,
        alt: "Study Atlas study workspace dashboard",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Study Atlas",
    description:
      "A personal study workspace for textbooks, past papers, flashcards, notes, summaries, and revision scheduling.",
    images: [absoluteUrl("/opengraph-image")],
  },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "Study Atlas",
  applicationCategory: "EducationalApplication",
  operatingSystem: "Web",
  url: siteUrl,
  description:
    "A personal study workspace for textbooks, past papers, flashcards, notes, summaries, revision analytics, and AI-assisted generation.",
  offers: {
    "@type": "Offer",
    price: "0",
    priceCurrency: "USD",
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;

  return (
    <html
      lang="en"
      suppressHydrationWarning
      className="h-full antialiased"
    >
      <body className="min-h-full flex flex-col">
        <script nonce={nonce} dangerouslySetInnerHTML={{__html: "try{const d=document.documentElement.dataset;if(localStorage.getItem('study-atlas-theme')==='dark')d.theme='dark';if(localStorage.getItem('study-atlas-paper')==='plain')d.paper='plain';if(localStorage.getItem('study-atlas-density')==='compact')d.density='compact';if(localStorage.getItem('study-atlas-mini')==='hidden')d.mini='hidden'}catch{}"}} />
        <script
          type="application/ld+json"
          nonce={nonce}
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
        />
        {children}
        {!isFolioPreview() && <>
          <FocusSync />
          <AppAnalytics />
          <WebVitalsReporter />
          <CookieConsent />
        </>}
      </body>
    </html>
  );
}
