import { PlanSummary } from "@/components/plan-summary";
import { getSupabaseAppSettings, listSupabasePomodoroSessions } from "@/lib/supabase-productivity";
import { todayInIndia } from "@/lib/study-plan";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { getCurrentAccountUser } from "@/lib/auth";
import {
  listStudyCards,
  reviewWindow,
  studyDayStart,
  getStudyCardCounts,
} from "@/lib/study-cards";
import { recall } from "@/lib/recall";

export const metadata = {
  title: "Flashcard analysis",
  robots: { index: false, follow: false },
};
const pct = (n: number, d: number) =>
  d ? Math.round((n * 100) / d) + "%" : "—";

export default async function Analysis({
  searchParams,
}: {
  searchParams: Promise<{ days?: string }>;
}) {
  const user = await getCurrentAccountUser();
  if (!user) redirect("/account");
  const span = (await searchParams).days === "7" ? 7 : 28;
  const now = new Date();
  const today = todayInIndia(+now);
  const [cards, logs, counts, settings, sessions] = await Promise.all([
    listStudyCards(user.id),
    reviewWindow(
      user.id,
      new Date(+studyDayStart(now) - (span * 2 - 1) * 86400000),
    ),
    getStudyCardCounts(user.id),
    getSupabaseAppSettings(user.id),
    listSupabasePomodoroSessions(user.id, today, today),
  ]);
  const a = recall(cards, logs, +now, span);
  const peak = Math.max(1, ...a.days.map((d) => d.total));
  const next = a.decks[0];
  const stats = [
    [
      "Deck coverage",
      pct(a.seen, cards.length),
      a.seen + " of " + cards.length + " cards seen",
    ],
    ["Reviews", a.total, a.previous + " in the previous " + span + " days"],
    [
      "Recall",
      pct(a.total - a.ratings[0], a.total),
      "Previous period · " + pct(a.previous - a.previousMiss, a.previous),
    ],
    [
      "Active days",
      a.days.filter((d) => d.total).length + " / " + span,
      a.ratings[0] + " rated Again",
    ],
  ];
  return (
    <AppShell title="Analysis" description="Your flashcard progress">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-bold tracking-widest text-accent uppercase">
            Flashcard analysis
          </p>
          <h1 className="headline mt-2">Recall overview</h1>
        </div>
        <div className="flex gap-2">
          {[7, 28].map((n) => (
            <Link
              key={n}
              href={"/analysis?days=" + n}
              aria-current={span === n ? "page" : undefined}
              className={span === n ? "action" : "tool"}
            >
              {n} days
            </Link>
          ))}
        </div>
      </header>
      <PlanSummary settings={settings} minutes={sessions.reduce((sum, session) => sum + session.focusMinutes, 0)} />
      <section className="atlas-grid">
        {stats.map(([name, value, detail]) => (
          <article key={name} className="surface">
            <h2>{name}</h2>
            <strong className="metric">{value}</strong>
            <small>{detail}</small>
          </article>
        ))}
      </section>
      <section className="grid gap-4 lg:grid-cols-[1.8fr_1fr]">
        <article className="surface">
          <h2>Daily reviews</h2>
          <small>
            Recall counts Hard, Good and Easy. Each rating counts once.
          </small>
          <div className="flex h-52 items-end gap-1 mt-6 border-b border-[var(--border-strong)]">
            {a.days.map((d) => (
              <div
                key={d.date}
                title={
                  d.date + " · " + d.total + " reviews · " + d.miss + " Again"
                }
                className="flex h-full flex-1 flex-col justify-end bg-[var(--panel)] rounded-t-md"
              >
                <div
                  className="bg-orange-400 rounded-t-sm"
                  style={{ height: (d.miss * 100) / peak + "%" }}
                />
                <div
                  className="atlas-bar"
                  style={{ height: ((d.total - d.miss) * 100) / peak + "%" }}
                />
              </div>
            ))}
          </div>
          <div className="flex justify-between mt-2 subtle">
            <span>{a.days[0].date}</span>
            <span>Peak · {peak === 1 && !a.total ? 0 : peak}</span>
            <span>Today</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 mt-5 gap-2">
            {["Again", "Hard", "Good", "Easy"].map((r, i) => (
              <div key={r}>
                <span
                  className={
                    "inline-block mr-2 size-2 rounded-full " +
                    (i ? "atlas-bar" : "bg-orange-400")
                  }
                />
                {r} <b>{a.ratings[i]}</b>
              </div>
            ))}
          </div>
        </article>
        <div className="grid gap-4">
          <article className="surface">
            <h2>Today’s queue</h2>
            <strong className="metric">{counts.dueReviews} due</strong>
            <small>{counts.newAvailable} new cards available</small>
            <div className="my-4">
              {next?.miss ? (
                <p>
                  Revisit <b>{next.name}</b>. You rated Again {next.miss} times
                  in {next.reviews} reviews.
                </p>
              ) : (
                <p>
                  {a.total
                    ? "No Again ratings in this period."
                    : "Review a card to start tracking your recall."}
                </p>
              )}
            </div>
            <Link href="/study/flashcards" className="action">
              Open flashcards <ArrowUpRight size={17} />
            </Link>
          </article>
          <article className="surface">
            <h2>Upcoming reviews</h2>
            <small>Next six days, as currently scheduled</small>
            <div className="flex justify-between mt-3">
              {a.due.slice(1).map((n, i) => (
                <div key={i} className="text-center">
                  <small>
                    {new Date(
                      +studyDayStart(now) + (i + 1) * 86400000,
                    ).toLocaleDateString("en-IN", {
                      weekday: "short",
                      timeZone: "Asia/Kolkata",
                    })}
                  </small>
                  <b className="block">{n}</b>
                </div>
              ))}
            </div>
          </article>
        </div>
      </section>
      <section className="surface">
        <h2>Learning stages</h2>
        <div className="atlas-grid mt-3">
          {["New", "Learning", "Review", "Relearning"].map((s, i) => (
            <div key={s}>
              {s} · <b>{a.states[i]}</b>
              <progress
                aria-label={s}
                max={cards.length || 1}
                value={a.states[i]}
              />
            </div>
          ))}
        </div>
      </section>
      <section className="surface">
        <h2>Deck progress</h2>
        <small>
          Sorted by Again ratings over {span} days. Coverage and lapses show
          your full history.
        </small>
        {!cards.length && (
          <p className="mt-4">
            No decks yet. Your first deck will appear here.
          </p>
        )}
        {a.decks.map((d, i) => (
          <div
            key={i}
            className="grid sm:grid-cols-[2fr_1fr_1fr] items-center gap-3 border-t border-[var(--border-soft)] mt-4 pt-4"
          >
            <div>
              <b>{d.name}</b>
              <progress aria-label={d.name} value={d.seen} max={d.total} />
              <small>
                {d.seen} / {d.total} seen
              </small>
            </div>
            <div>
              {pct(d.reviews - d.miss, d.reviews)} recall
              <br />
              <small>{d.reviews} reviews</small>
            </div>
            <div>
              {d.miss} Again
              <br />
              <small>{d.lapses} lifetime lapses</small>
            </div>
          </div>
        ))}
      </section>
    </AppShell>
  );
}
