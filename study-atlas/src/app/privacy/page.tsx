import { getCurrentAccountUser } from "@/lib/auth";
import type { Metadata } from "next";
import Link from "next/link";

import { AppShell } from "@/components/app-shell";
import { CookiePreferences } from "@/components/cookie-consent";
import { absoluteUrl } from "@/lib/site";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "How Study Atlas collects, uses, stores, and protects account and study workspace data.",
  alternates: {
    canonical: absoluteUrl("/privacy"),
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

export default async function PrivacyPage() {
  const user = await getCurrentAccountUser();
  return (
    <AppShell
      signedOut={!user}
      title="Privacy policy."
      description="How Study Atlas handles account, study, storage, AI generation, and monitoring data."
      badge={`Last updated ${updatedAt}`}
    >
      <div className="grid gap-5">
        <Section title="Who we are">
          <p>
            Study Atlas is a personal study workspace for managing subjects, PDFs, lecture notes,
            generated notes, flashcards, revision schedules, and productivity activity.
          </p>
          <p>
            For privacy questions or deletion requests, contact{" "}
            <a className="underline underline-offset-4" href="mailto:support@studyatlas.online">
              support@studyatlas.online
            </a>
            .
          </p>
        </Section>

        <Section title="Information we collect">
          <ul className="list-disc space-y-2 pl-5">
            <li>Account details such as name, email address, verification status, and authentication identifiers.</li>
            <li>Study workspace content such as subjects, chapters, uploaded material metadata, notes, flashcards, review history, calendar tasks, Pomodoro sessions, and settings.</li>
            <li>Files or file references you add, including local upload metadata and Google Drive links or identifiers when you connect Drive.</li>
            <li>AI generation inputs and outputs, such as source text, generated notes, generated flashcards, and provider status needed to complete the request.</li>
            <li>Operational data such as request logs, error events, device/browser information, IP-derived region, and security/rate-limit events.</li>
          </ul>
        </Section>

        <Section title="How we use information">
          <ul className="list-disc space-y-2 pl-5">
            <li>To create and secure your account, verify your email, maintain sessions, and prevent abuse.</li>
            <li>To save, sync, and display your study data across the app.</li>
            <li>To generate notes, flashcards, summaries, and other study outputs when you request them.</li>
            <li>To provide optional storage choices, including local app storage or your connected Google Drive.</li>
            <li>To debug errors, monitor reliability, improve performance, and protect the service.</li>
          </ul>
        </Section>

        <Section title="Storage and third-party services">
          <p>
            Study Atlas uses Supabase for authentication and database storage, Vercel for hosting
            and optional product analytics, Sentry for error monitoring, and Resend or a similar transactional email provider for
            account emails. AI generation may use providers such as Google Gemini, Groq, or OpenRouter
            depending on the selected route.
          </p>
          <p>
            If you connect Google Drive, Study Atlas stores the connection information needed to save
            or access files in your own Drive according to the permissions you grant. You can disconnect
            Drive from the app or from your Google Account permissions.
          </p>
        </Section>

        <Section title="Cookies and local storage">
          <p>
            Essential cookies are used for sign-in, session security, and application integrity. These
            are required for the app to work and are not optional.
          </p>
          <p>
            Optional analytics or product-measurement cookies are blocked unless you accept optional
            cookies in the consent banner. Your choice is stored in your browser&apos;s local storage so
            the banner does not keep reappearing.
          </p>
          <CookiePreferences />
        </Section>

        <Section title="Your choices and rights">
          <ul className="list-disc space-y-2 pl-5">
            <li>You can choose whether files are stored locally by the app or in your own connected Google Drive where supported.</li>
            <li>You can request access, correction, export, or deletion of your account and study data from the Account page.</li>
            <li>You can clear optional cookie consent by clearing site data in your browser.</li>
            <li>You can revoke connected Google Drive access through your Google Account settings.</li>
          </ul>
        </Section>

        <Section title="Retention and deletion">
          <p>
            We keep account and study data while your account is active or as needed to provide the
            service, comply with legal obligations, resolve disputes, and protect the app. You may
            request deletion from the Account page, or by emailing support if you cannot sign in.
            Deletion may not remove backups or provider logs immediately, but those records will age
            out under the relevant provider retention policies.
          </p>
        </Section>

        <Section title="Security">
          <p>
            Study Atlas uses HTTPS, secure session cookies, authentication controls, rate limiting,
            security headers, and database access controls. No online service can guarantee absolute
            security, but we design the app to reduce unnecessary data exposure.
          </p>
        </Section>

        <Section title="Children">
          <p>
            Study Atlas is not intended for children under 13. If you believe a child has provided
            personal information, contact us so we can review and delete it where appropriate.
          </p>
        </Section>

        <Section title="Changes">
          <p>
            We may update this policy as the product changes. The updated date above will show the
            latest version. Continued use of Study Atlas after an update means the revised policy applies.
          </p>
          <p>
            Also read the{" "}
            <Link className="underline underline-offset-4" href="/terms">
              Terms and Conditions
            </Link>
            .
          </p>
        </Section>
      </div>
    </AppShell>
  );
}
