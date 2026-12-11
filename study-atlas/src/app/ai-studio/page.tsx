import type { Metadata } from "next";
import Link from "next/link";
import { Brain, FileText, MessageSquareText, Settings2 } from "lucide-react";
import { redirect } from "next/navigation";

import { AiStudioTabs } from "@/components/ai-studio-tabs";
import { AppShell } from "@/components/app-shell";
import { getCurrentAccountUser } from "@/lib/auth";
import { timed } from "@/lib/perf";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "AI Studio",
  description: "Generate Study Atlas AI notes, flashcards, and ask questions against your study library.",
  robots: {
    index: false,
    follow: false,
  },
};

export default async function AiStudioPage() {
  const user = await getCurrentAccountUser();

  if (!user) {
    redirect("/account");
  }

  const { getCachedDashboardDataForUser } = await import("@/lib/materials");
  const dashboard = await timed("page.aiStudio.dashboard", () => getCachedDashboardDataForUser(user.id));
  const activeProvider =
    dashboard.llm.providers.find((provider) => provider.provider === dashboard.llm.provider)?.label ?? "LLM";
  const studioCards = [
    { title: "AI Notes", detail: "Generate clean notes from source books and lecture material.", href: "/ai-studio/notes", icon: FileText, tone: "bg-[#dff6f2]" },
    { title: "AI Flashcards", detail: "Turn high-yield material into spaced-recall cards.", href: "/ai-studio/flashcards", icon: Brain, tone: "bg-[#fcffe8]" },
    { title: "Ask Library", detail: "Ask questions against your uploaded books, notes, and PDFs.", href: "/ai-studio/ask", icon: MessageSquareText, tone: "bg-white" },
  ];

  return (
    <AppShell title="AI Studio" description="Generation and library Q&A are separated from study mode to control load and token use.">
      <AiStudioTabs />

      <section className="rounded-[1.65rem] bg-black p-6 text-white">
        <p className="text-xs font-black uppercase tracking-[0.2em] text-white/45">Provider</p>
        <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-5xl font-black leading-none tracking-[-0.08em]">
              {dashboard.llm.connected ? activeProvider : "Local mode"}
            </p>
            <p className="mt-2 text-sm font-bold text-white/55">
              {dashboard.llm.connected ? dashboard.llm.model : "Connect Gemini, OpenRouter, or Groq in settings."}
            </p>
          </div>
          <Link href="/ai-studio/notes" className="no-control-motion inline-flex items-center gap-2 rounded-full bg-white px-5 py-3 text-sm font-black text-black">
            <Settings2 className="h-4 w-4" />
            Choose AI
          </Link>
        </div>
        <div className="mt-5 grid gap-3 md:grid-cols-3">
          {dashboard.llm.providers.map((provider) => (
            <div key={provider.provider} className="rounded-2xl border border-white/12 bg-white/10 p-4">
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-black">{provider.label}</p>
                <span className={`h-3 w-3 rounded-full ${provider.connected ? "bg-[#18c97b]" : "bg-white/18"}`} />
              </div>
              <p className="mt-2 text-xs font-bold text-white/55">{provider.connected ? provider.model : "API key missing"}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-3">
        {studioCards.map((card) => {
          const Icon = card.icon;
          return (
          <Link key={card.href} href={card.href} className={`no-control-motion rounded-[1.45rem] border border-black/8 p-5 text-black transition duration-100 hover:-translate-y-1 hover:border-black/18 ${card.tone}`}>
            <Icon className="h-6 w-6" strokeWidth={2.2} />
            <h2 className="mt-8 text-2xl font-black tracking-[-0.06em]">{card.title}</h2>
            <p className="mt-3 text-sm font-semibold leading-6 text-[#687875]">{card.detail}</p>
          </Link>
          );
        })}
      </section>
    </AppShell>
  );
}
