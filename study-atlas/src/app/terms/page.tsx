import { getCurrentAccountUser } from "@/lib/auth";
import type { Metadata } from "next";
import Link from "next/link";

import { AppShell } from "@/components/app-shell";
import { absoluteUrl } from "@/lib/site";

export const metadata: Metadata = {
  title: "Terms and Conditions",
  description: "Terms for using Study Atlas accounts, study tools, AI features, and storage integrations.",
  alternates: {
    canonical: absoluteUrl("/terms"),
  },
};

const updatedAt = "May 9, 2026";

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-[1.5rem] border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] p-6 shadow-[0_18px_50px_var(--shadow-color)]">
      <h2 className="text-2xl font-black tracking-[-0.04em]">{title}</h2>
      <div className="mt-4 grid gap-3 text-sm font-semibold leading-7 text-[color:var(--foreground-soft)]">
        {children}
      </div>
    </section>
  );
}

export default async function TermsPage() {
  const user = await getCurrentAccountUser();
  return (
    <AppShell
      signedOut={!user}
      title="Terms and conditions."
      description="The rules for using Study Atlas, including accounts, uploaded content, AI outputs, and connected storage."
      badge={`Last updated ${updatedAt}`}
    >
      <div className="grid gap-5">
        <Section title="Agreement">
          <p>
            These terms govern your use of Study Atlas. By creating an account, signing in, uploading
            content, connecting storage, or using AI generation, you agree to these terms.
          </p>
          <p>
            If you do not agree, do not use the app. For questions, contact{" "}
            <a className="underline underline-offset-4" href="mailto:support@studyatlas.online">
              support@studyatlas.online
            </a>
            .
          </p>
        </Section>

        <Section title="Accounts and security">
          <ul className="list-disc space-y-2 pl-5">
            <li>You must provide accurate account information and keep your credentials secure.</li>
            <li>You are responsible for activity under your account unless caused by Study Atlas security failure.</li>
            <li>Study Atlas may require email verification, rate-limit requests, revoke sessions, or suspend access to protect the service.</li>
            <li>You must not attempt to bypass authentication, authorization, rate limits, or storage controls.</li>
          </ul>
        </Section>

        <Section title="Your content">
          <p>
            You keep ownership of the notes, PDFs, text, flashcards, study plans, and other material
            you add to Study Atlas. You give Study Atlas permission to store, process, display, and
            transmit that content only as needed to operate the app and the features you request.
          </p>
          <p>
            You must have the right to upload or process the content you add. Do not upload unlawful,
            harmful, private third-party, or copyright-infringing material.
          </p>
        </Section>

        <Section title="AI features">
          <p>
            Study Atlas can generate notes, flashcards, summaries, and other study material using AI
            providers. AI outputs may be incomplete, inaccurate, outdated, or unsuitable for your exam
            or curriculum. You are responsible for reviewing outputs before relying on them.
          </p>
          <p>
            Do not use AI features to process content you are not allowed to share with external AI
            providers. Provider availability, speed, and quality may vary.
          </p>
        </Section>

        <Section title="Storage choices">
          <p>
            Study Atlas may let you store files locally through the app or connect your own Google Drive.
            If you connect Google Drive, you are responsible for the Google account, permissions, storage
            limits, and any files saved there.
          </p>
          <p>
            Disconnecting Drive may prevent Study Atlas from accessing Drive-backed files. It does not
            automatically delete files already stored in your Google Drive.
          </p>
        </Section>

        <Section title="Acceptable use">
          <ul className="list-disc space-y-2 pl-5">
            <li>Do not attack, overload, scrape, reverse engineer, or interfere with the app.</li>
            <li>Do not upload malware or content designed to compromise other users or systems.</li>
            <li>Do not use Study Atlas to violate laws, exam rules, platform rules, or third-party rights.</li>
            <li>Do not resell, sublicense, or provide unauthorized access to the service.</li>
          </ul>
        </Section>

        <Section title="Service changes and availability">
          <p>
            Study Atlas is evolving. Features may change, break, be limited, or be removed. We may
            perform maintenance, change providers, impose usage limits, or restrict access where needed
            for reliability, security, or product direction.
          </p>
        </Section>

        <Section title="Disclaimers">
          <p>
            Study Atlas is provided on an “as is” and “as available” basis. It is a study aid, not a
            guarantee of academic, exam, professional, legal, tax, financial, or career outcomes.
          </p>
          <p>
            To the fullest extent permitted by law, Study Atlas disclaims warranties of accuracy,
            availability, fitness for a particular purpose, and non-infringement.
          </p>
        </Section>

        <Section title="Limitation of liability">
          <p>
            To the fullest extent permitted by law, Study Atlas will not be liable for indirect,
            incidental, special, consequential, exemplary, or punitive damages, or for lost data,
            lost profits, lost opportunity, or reliance on AI-generated content.
          </p>
        </Section>

        <Section title="Termination">
          <p>
            You may stop using Study Atlas at any time. We may suspend or terminate access if you
            violate these terms, create risk for the app or others, or if continued access would be
            unlawful or impractical.
          </p>
        </Section>

        <Section title="Privacy">
          <p>
            The{" "}
            <Link className="underline underline-offset-4" href="/privacy">
              Privacy Policy
            </Link>{" "}
            explains how Study Atlas collects, uses, stores, and shares information. It is part of
            these terms.
          </p>
        </Section>
      </div>
    </AppShell>
  );
}
