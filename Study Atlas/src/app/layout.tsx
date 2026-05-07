import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Study Atlas",
  description:
    "A personal study workspace for textbooks, past papers, flashcards, notes, summaries, and revision scheduling.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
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
