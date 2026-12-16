import { getCurrentAccountUser } from "@/lib/auth";
import type { Metadata } from "next";
import Link from "next/link";

import { AppShell } from "@/components/app-shell";
import { absoluteUrl } from "@/lib/site";

export const metadata: Metadata = {
  title: "Accessibility Statement",
  description: "Study Atlas accessibility goals, supported features, and contact path for accessibility feedback.",
  alternates: {
    canonical: absoluteUrl("/accessibility"),
  },
};

const updatedAt = "May 11, 2026";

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

export default async function AccessibilityPage() {
  const user = await getCurrentAccountUser();
  return (
    <AppShell
      signedOut={!user}
      title="Accessibility statement."
      description="Study Atlas aims to keep the core study workspace usable with keyboard navigation, readable contrast, and responsive layouts."
      badge={`Last updated ${updatedAt}`}
    >
      <div className="grid gap-5">
        <Section title="Our commitment">
          <p>
            Study Atlas is built to support students working across notes, PDFs, flashcards,
            revision plans, analytics, and AI-generated study material. We aim to follow WCAG 2.1
            Level AA guidance where practical for the current product stage.
          </p>
        </Section>

        <Section title="What we currently support">
          <ul className="list-disc space-y-2 pl-5">
            <li>Responsive layouts for desktop, tablet, and mobile viewports.</li>
            <li>Keyboard-accessible buttons, links, tabs, forms, and dialogs across the main app shell.</li>
            <li>Visible focus states on interactive controls.</li>
            <li>High-contrast light and dark themes with semantic text colors.</li>
            <li>Alternative text or accessible labels for icon-only controls where the action is not obvious.</li>
            <li>Reduced reliance on color alone in core status labels, charts, and controls.</li>
          </ul>
        </Section>

        <Section title="Known areas we are still improving">
          <ul className="list-disc space-y-2 pl-5">
            <li>More complete screen-reader descriptions for complex analytics charts and heatmaps.</li>
            <li>More consistent keyboard shortcuts for study workflows such as flashcard review and calendar tasks.</li>
            <li>Ongoing mobile testing on real Android and iOS devices, not only browser emulation.</li>
            <li>Further color and contrast review whenever new UI themes are added.</li>
          </ul>
        </Section>

        <Section title="Feedback">
          <p>
            If you find an accessibility problem, email{" "}
            <a className="underline underline-offset-4" href="mailto:support@studyatlas.online">
              support@studyatlas.online
            </a>{" "}
            with the page URL, browser/device, and a short description of what was difficult to use.
          </p>
          <p>
            You can also review our{" "}
            <Link className="underline underline-offset-4" href="/privacy">
              Privacy Policy
            </Link>{" "}
            and{" "}
            <Link className="underline underline-offset-4" href="/terms">
              Terms
            </Link>
            .
          </p>
        </Section>
      </div>
    </AppShell>
  );
}
