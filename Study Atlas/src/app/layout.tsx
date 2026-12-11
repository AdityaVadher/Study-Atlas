import type { Metadata } from "next";
import { connection } from "next/server";
import "./globals.css";

import { absoluteUrl, siteUrl } from "@/lib/site";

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
  },
  twitter: {
    card: "summary",
    title: "Study Atlas",
    description:
      "A personal study workspace for textbooks, past papers, flashcards, notes, summaries, and revision scheduling.",
  },
  icons: {
    icon: "/favicon.ico",
    shortcut: "/favicon.ico",
    apple: "/favicon.ico",
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  await connection();

  return (
    <html
      lang="en"
      suppressHydrationWarning
      className="h-full antialiased"
    >
      <body className="min-h-full flex flex-col">
        {children}
      </body>
    </html>
  );
}
