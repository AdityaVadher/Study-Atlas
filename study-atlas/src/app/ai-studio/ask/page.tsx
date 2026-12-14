import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { Ask } from "@/components/ask";
import { getCurrentAccountUser } from "@/lib/auth";
import { getPrimaryLlmProvider } from "@/lib/llm-providers";

export const metadata = {
  title: "Ask AI",
  robots: { index: false, follow: false },
};
export default async function AskPage() {
  if (!(await getCurrentAccountUser())) redirect("/account");
  return (
    <AppShell title="Ask AI" description="Answers from your materials">
      <Ask provider={getPrimaryLlmProvider()?.label} />
    </AppShell>
  );
}
