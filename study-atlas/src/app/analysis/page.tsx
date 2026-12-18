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
import {
  ActivityTrends,
  type ActivityParams,
} from "@/components/activity-trends";
import { recall } from "@/lib/recall";
import { groupDecksBySubject } from "@/lib/deck-subjects";
import { formatRange } from "@/lib/format-date";

export const metadata = {
  title: "Analysis",
  robots: { index: false, follow: false },
};
const pct = (n: number, d: number) =>
  d ? Math.round((n * 100) / d) + "%" : "—";

export default async function Analysis({
  searchParams,
}: {
  searchParams: Promise<ActivityParams & { days?: string; view?: string }>;
}) {
  const user = await getCurrentAccountUser();
  if (!user) redirect("/account");
  const params = await searchParams;
  const activity = params.view === "activity";
  return (
    <AppShell title="Analysis" description="Review and study trends">
      <header className="page-heading">
        <h1 className="headline">Analysis</h1>
        <nav aria-label="Analysis views" className="view-switch">
          <Link
            aria-current={activity ? undefined : "page"}
            href="/analysis"
          >
            Recall
          </Link>
          <Link
            aria-current={activity ? "page" : undefined}
            href="/analysis?view=activity"
          >
            Study activity
          </Link>
        </nav>
      </header>
      {activity ? (
        <ActivityTrends owner={user.id} params={params} />
      ) : (
        <RecallOverview owner={user.id} span={params.days === "7" ? 7 : 28} />
      )}
    </AppShell>
  );
}

async function RecallOverview({
  owner,
  span,
}: {
  owner: string;
  span: number;
}) {
  const now = new Date();
  const [cards, logs, counts] = await Promise.all([
    listStudyCards(owner),
    reviewWindow(
      owner,
      new Date(+studyDayStart(now) - (span * 2 - 1) * 86400000),
    ),
    getStudyCardCounts(owner),
  ]);
  const a = recall(cards, logs, +now, span);
  const peak = Math.max(1, ...a.days.map((d) => d.total));
  const next = a.decks[0];
  const change =
    a.total && a.previous
      ? Math.round(100 * (a.previousMiss / a.previous - a.ratings[0] / a.total))
      : null;
  const queue = counts.dueReviews + counts.newAvailable;
  const stats = [
    [
      "Lifetime coverage",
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
    <>
      {!cards.length && !a.total ? (
        <section className="surface analysis-card grid gap-2 justify-items-start">
          <h2 className="font-[family-name:var(--font-atlas-display)] text-2xl">
            Recall
          </h2>
          <p className="subtle">
            Review flashcards to see your recall rate and which decks need
            practice.
          </p>
          <Link className="tool" href="/study/flashcards">
            Go to Cards <ArrowUpRight size={16} />
          </Link>
        </section>
      ) : (
        <>
          <header className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-semibold">Recall · last {span} days</h2>
              <p className="subtle">{formatRange(a.days[0].date, a.days[span - 1].date)}</p>
            </div>
            <div className="view-switch" role="group" aria-label="Recall period">
              {[7, 28].map((n) => (
                <Link
                  key={n}
                  href={"/analysis?days=" + n}
                  aria-current={span === n ? "page" : undefined}
                >
                  {n} days
                </Link>
              ))}
            </div>
          </header>
          <section className="summary-strip">
            {stats.map(([name, value, detail]) => (
              <article key={name} className="min-w-0">
                <h3>{name}</h3>
                <strong className="metric">{value}</strong>
                <small>{detail}</small>
              </article>
            ))}
          </section>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm">
              {change === null
                ? a.total
                  ? "No reviews in the previous period."
                  : "No reviews in this period. Recall needs at least one rating."
                : `Recall ${change === 0 ? "held steady" : (change > 0 ? "rose" : "fell") + " by " + Math.abs(change) + " percentage " + (Math.abs(change) === 1 ? "point" : "points")} compared with the previous ${span} days.`}
            </p>
            <Link className="tool" href="/study/flashcards">
              {queue
                ? "Review " + queue + (queue === 1 ? " card" : " cards")
                : "Open flashcards"}{" "}
              <ArrowUpRight size={16} />
            </Link>
          </div>
          <section className="grid gap-4 md:grid-cols-[minmax(0,1.8fr)_minmax(280px,1fr)]">
            {a.total > 0 && (
              <article className="surface analysis-card">
                <h2>Daily reviews</h2>
                <small>
                  Recall counts Hard, Good and Easy. Each rating counts once.
                </small>
                <div className="flex h-52 items-end gap-1 mt-6 border-b border-[var(--border-strong)]">
                  {a.days.map((d) => (
                    <div
                      key={d.date}
                      role="img"
                      aria-label={`${d.date}: ${d.total} ${d.total === 1 ? "review" : "reviews"}, ${d.miss} Again`}
                      title={
                        d.date +
                        " · " +
                        d.total +
                        " reviews · " +
                        d.miss +
                        " Again"
                      }
                      className="flex h-full flex-1 flex-col justify-end bg-[var(--panel)] rounded-t-md"
                    >
                      <div
                        className="bg-orange-400 rounded-t-sm"
                        style={{ height: (d.miss * 100) / peak + "%" }}
                      />
                      <div
                        className="atlas-bar"
                        style={{
                          height: ((d.total - d.miss) * 100) / peak + "%",
                        }}
                      />
                    </div>
                  ))}
                </div>
                <div className="flex flex-wrap justify-between gap-2 mt-2 subtle">
                  <span>{a.days[0].date}</span>
                  <span>Peak · {peak}</span>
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
            )}
            <div
              className={a.total ? "grid gap-4 content-start" : "md:col-span-2"}
            >
              {next?.miss ? (
                <article className="surface analysis-card">
                  <h2>Revisit {next.name}</h2>
                  <p className="mt-2 text-sm">
                    Again: {next.miss} of {next.reviews} ratings.
                  </p>
                </article>
              ) : null}
              <article className="surface analysis-card">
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
          <section className="surface analysis-card">
            <h2>Current learning stages</h2>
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
          <section className="surface analysis-card">
            <h2>Deck progress</h2>
            <small>
              One row per subject, in paper order. Open a subject for its
              chapters, sorted by Again ratings over {span} days. Coverage and
              lapses show your full history.
            </small>
            {!cards.length && (
              <p className="mt-4">
                No decks yet. Your first deck will appear here.
              </p>
            )}
            {groupDecksBySubject(a.decks).map((g) => (
              <details
                key={g.key}
                className="subject-progress"
                data-subject-tone={g.icon ?? undefined}
              >
                <summary className="subject-progress-row no-control-motion">
                  <div className="min-w-0">
                    <b>{g.code}</b>
                    {g.name !== g.code && (
                      <span className="subtle"> · {g.name}</span>
                    )}
                    <progress
                      aria-label={g.name + " cards seen"}
                      value={g.seen}
                      max={g.total || 1}
                    />
                    <small>
                      {g.seen} / {g.total} seen · {g.decks.length}{" "}
                      {g.decks.length === 1 ? "chapter" : "chapters"}
                    </small>
                  </div>
                  <div>
                    {pct(g.reviews - g.miss, g.reviews)} recall
                    <br />
                    <small>
                      {g.reviews} {g.reviews === 1 ? "review" : "reviews"}
                    </small>
                  </div>
                  <div>
                    {g.miss} Again
                    <br />
                    <small>{g.lapses} lifetime lapses</small>
                  </div>
                </summary>
                {g.decks.map((d, i) => (
                  <div
                    key={i}
                    className="grid [overflow-wrap:anywhere] sm:grid-cols-[2fr_1fr_1fr] items-center gap-3 border-t border-[var(--border-soft)] mt-3 pt-3"
                  >
                    <div>
                      <b>
                        {d.name.startsWith(g.code + " · ")
                          ? d.name.slice(g.code.length + 3)
                          : d.name}
                      </b>
                      <progress
                        aria-label={d.name}
                        value={d.seen}
                        max={d.total}
                      />
                      <small>
                        {d.seen} / {d.total} seen
                      </small>
                    </div>
                    <div>
                      {pct(d.reviews - d.miss, d.reviews)} recall
                      <br />
                      <small>
                        {d.reviews} {d.reviews === 1 ? "review" : "reviews"}
                      </small>
                    </div>
                    <div>
                      {d.miss} Again
                      <br />
                      <small>{d.lapses} lifetime lapses</small>
                    </div>
                  </div>
                ))}
              </details>
            ))}
          </section>
        </>
      )}
    </>
  );
}
