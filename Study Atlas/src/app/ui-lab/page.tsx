import type { Metadata } from "next";
import {
  BarChart3,
  BookOpenCheck,
  ChevronDown,
  Cloud,
  FileText,
  FolderOpen,
  HelpCircle,
  Info,
  LockKeyhole,
  Mail,
  MoreVertical,
  NotebookTabs,
  Search,
  Sparkles,
  TimerReset,
  UserPlus,
  WandSparkles,
} from "lucide-react";

export const metadata: Metadata = {
  title: "UI Lab",
  description: "Experimental Study Atlas interface preview.",
  robots: {
    index: false,
    follow: false,
  },
};

const navItems = [
  [BarChart3, "Analysis"],
  [BookOpenCheck, "Study"],
  [WandSparkles, "AI Studio"],
  [HelpCircle, "Help"],
] as const;

const dashboardFilters = ["Due 38", "Urgent 18", "Focus 125m", "This week"];

const topMetrics = [
  ["38", "Due cards", "18 urgent"],
  ["125m", "Focus", "180m target"],
  ["72%", "Syllabus", "24 chapters"],
] as const;

const subjects = [
  { name: "Financial Reporting", short: "FR", progress: 76, due: 18, notes: 12, cards: 84 },
  { name: "Audit", short: "Audit", progress: 52, due: 9, notes: 8, cards: 61 },
  { name: "SCMPE", short: "SCMPE", progress: 84, due: 5, notes: 16, cards: 92 },
  { name: "Law", short: "Law", progress: 36, due: 6, notes: 6, cards: 44 },
  { name: "Tax", short: "Tax", progress: 61, due: 8, notes: 9, cards: 73 },
] as const;

const studyCards = [
  ["FR Ind AS", "18 due", "Weak recall"],
  ["Audit SA 315", "9 due", "High yield"],
  ["SCMPE pricing", "14 due", "Maintain"],
] as const;

const files = [
  ["CH 1 Intro to FR", "PDF reader", "Drive"],
  ["Ind AS notes", "Generated", "Local"],
  ["May mock deck", "Flashcards", "Drive"],
] as const;

function LogoMark() {
  return (
    <div className="grid h-11 w-11 shrink-0 place-items-center rounded-[1.05rem] bg-black text-[15px] font-black tracking-[-0.08em] text-white shadow-[0_14px_28px_rgba(39,60,57,0.18)]">
      SA
    </div>
  );
}

function HoverHint({
  label,
  dark = false,
}: {
  label: string;
  dark?: boolean;
}) {
  return (
    <span className="group relative inline-grid h-8 w-8 place-items-center">
      <Info className={`h-4 w-4 ${dark ? "text-white/60" : "text-[#5d6967]"}`} strokeWidth={2.35} />
      <span
        className={`pointer-events-none absolute right-0 top-9 z-30 w-60 rounded-2xl px-4 py-3 text-left text-xs font-bold leading-5 opacity-0 shadow-[0_18px_40px_rgba(31,52,49,0.18)] transition-opacity duration-100 group-hover:opacity-100 ${
          dark ? "bg-white text-black" : "bg-black text-white"
        }`}
      >
        {label}
      </span>
    </span>
  );
}

function CardMenu({ dark = false }: { dark?: boolean }) {
  return (
    <button
      type="button"
      aria-label="More options"
      className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${
        dark ? "bg-white/12 text-white" : "bg-[#eef6f4] text-black"
      }`}
    >
      <MoreVertical className="h-5 w-5" strokeWidth={2.4} />
    </button>
  );
}

function TopNav() {
  return (
    <header className="sticky top-0 z-20 -mx-4 border-b border-black/5 bg-[#eff7f5]/92 px-4 py-3 backdrop-blur-xl sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
      <div className="grid gap-3 xl:grid-cols-[auto_minmax(460px,1fr)_minmax(230px,320px)_auto] xl:items-center">
        <div className="flex items-center gap-3">
          <LogoMark />
          <p className="text-2xl font-black tracking-[-0.07em] sm:text-3xl">Study Atlas</p>
        </div>

        <nav className="grid max-w-3xl grid-cols-4 rounded-full bg-white/52 p-1 text-xs font-black text-[#60706d] shadow-[inset_0_1px_0_rgba(255,255,255,0.85)] sm:text-sm">
          {navItems.map(([Icon, label], index) => (
            <a
              key={label}
              href={index === 0 ? "#analysis" : `#${label.toLowerCase().replace(" ", "-")}`}
              className={`flex min-h-11 items-center justify-center gap-2 rounded-full px-3 ${
                index === 0 ? "bg-white text-black shadow-[0_12px_28px_rgba(40,69,68,0.1)]" : ""
              }`}
            >
              <Icon className="h-4 w-4" strokeWidth={2.35} />
              <span className="hidden sm:inline">{label}</span>
            </a>
          ))}
        </nav>

        <label className="flex min-h-11 items-center gap-3 rounded-full bg-white/52 px-4 text-[#596967]">
          <Search className="h-5 w-5" strokeWidth={2.25} />
          <span className="text-sm font-bold">Search notes, PDFs, cards</span>
        </label>

        <div className="flex items-center gap-3">
          <button type="button" aria-label="Storage status" className="grid h-11 w-11 place-items-center rounded-full bg-white/52">
            <Cloud className="h-5 w-5" strokeWidth={2.35} />
          </button>
          <div className="h-11 w-11 overflow-hidden rounded-full bg-[radial-gradient(circle_at_50%_35%,#f7d8cf,#53362f)]" />
        </div>
      </div>
    </header>
  );
}

function MiniLineChart() {
  return (
    <svg viewBox="0 0 420 150" className="h-24 w-full">
      <path
        d="M12 80 C54 100 72 42 112 64 C150 86 170 118 206 54 C244 -4 268 122 308 110 C342 100 366 64 408 78"
        fill="none"
        stroke="#18c97b"
        strokeLinecap="round"
        strokeWidth="5"
      />
      <path
        d="M12 104 C64 112 92 66 140 70 C184 74 204 120 244 100 C282 82 302 70 340 90 C372 104 388 94 408 100"
        fill="none"
        stroke="#080b0b"
        strokeLinecap="round"
        strokeWidth="3"
      />
    </svg>
  );
}

function ReviewFlowCard() {
  return (
    <section className="rounded-[1.65rem] bg-[#dff6f2] p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <h2 className="text-lg font-black tracking-[-0.055em]">Review Flow</h2>
          <HoverHint label="Tracks due cards, urgent cards, and retention drift without adding permanent helper text to the card." />
        </div>
        <CardMenu />
      </div>
      <div className="mt-5">
        <MiniLineChart />
      </div>
      <div className="mt-4 grid grid-cols-3 gap-3">
        {[
          ["38", "Due"],
          ["18", "Urgent"],
          ["91%", "Retention"],
        ].map(([value, label]) => (
          <div key={label} className="rounded-[1.05rem] bg-white/62 px-3 py-2.5">
            <p className="text-2xl font-black tracking-[-0.07em]">{value}</p>
            <p className="text-xs font-bold text-[#5d6b69]">{label}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

function FocusCard() {
  return (
    <section className="rounded-[1.65rem] bg-white/74 p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <h2 className="text-lg font-black tracking-[-0.055em]">Focus Blocks</h2>
          <HoverHint label="Shows how many deep work blocks are left today and whether the weekly target is on pace." />
        </div>
        <TimerReset className="h-5 w-5 text-[#60706d]" strokeWidth={2.4} />
      </div>
      <p className="mt-8 text-6xl font-black leading-none tracking-[-0.09em]">4</p>
      <div className="mt-7 h-2 overflow-hidden rounded-full bg-black/10">
        <div className="h-full w-[58%] rounded-full bg-black" />
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3 text-sm font-black">
        <span className="rounded-full bg-[#eef6f4] px-4 py-2">2 left</span>
        <span className="rounded-full bg-[#eef6f4] px-4 py-2">125m</span>
      </div>
    </section>
  );
}

function NotesCoverageCard() {
  return (
    <section className="rounded-[1.65rem] bg-[#fcffe8] p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <h2 className="text-lg font-black tracking-[-0.055em]">Notes Coverage</h2>
          <HoverHint label="Shows generated notes linked to source PDFs, so gaps can be fixed from Study or AI Studio." />
        </div>
        <NotebookTabs className="h-5 w-5 text-[#60706d]" strokeWidth={2.4} />
      </div>
      <p className="mt-8 text-6xl font-black leading-none tracking-[-0.09em]">82%</p>
      <div className="mt-7 h-2 overflow-hidden rounded-full bg-black/10">
        <div className="h-full w-[82%] rounded-full bg-black" />
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3 text-sm font-black">
        <span className="rounded-full bg-white/74 px-4 py-2">42 notes</span>
        <span className="rounded-full bg-white/74 px-4 py-2">18 PDFs</span>
      </div>
    </section>
  );
}

function RecallMatrixCard() {
  const cells = Array.from({ length: 42 }, (_, index) => {
    const palette = ["bg-[#18c97b]", "bg-[#c9f7ef]", "bg-[#eef04c]", "bg-white/22", "bg-[#4f5b59]"];
    return palette[(index * 5 + Math.floor(index / 7)) % palette.length];
  });

  return (
    <section className="rounded-[1.65rem] bg-black p-5 text-white">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <h2 className="text-lg font-black tracking-[-0.055em]">Recall Matrix</h2>
          <HoverHint dark label="Condenses subject readiness into a scan-friendly recall grid." />
        </div>
        <CardMenu dark />
      </div>
      <div className="mt-5 grid grid-cols-7 gap-1.5">
        {cells.map((color, index) => (
          <span key={index} className={`h-7 rounded-md ${color}`} />
        ))}
      </div>
      <div className="mt-6 grid grid-cols-2 gap-4">
        <div>
          <p className="text-xs font-bold text-white/55">Ready</p>
          <p className="mt-1 flex items-center gap-2 text-3xl font-black tracking-[-0.07em]">
            <span className="h-7 w-1.5 rounded-full bg-[#18c97b]" /> 65%
          </p>
        </div>
        <div>
          <p className="text-xs font-bold text-white/55">Weak</p>
          <p className="mt-1 flex items-center gap-2 text-3xl font-black tracking-[-0.07em]">
            <span className="h-7 w-1.5 rounded-full bg-[#eef04c]" /> 35%
          </p>
        </div>
      </div>
    </section>
  );
}

function SubjectLoadCard() {
  return (
    <section className="rounded-[1.65rem] bg-black p-5 text-white lg:col-span-7">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-2">
          <h2 className="text-lg font-black tracking-[-0.055em]">Subject Load</h2>
          <HoverHint dark label="Balances active notes, cards, tests, and due pressure by subject." />
        </div>
        <div className="flex gap-4 text-xs font-bold text-white/72">
          <span className="flex items-center gap-2"><span className="h-3 w-3 rounded bg-[#18c97b]" /> Notes</span>
          <span className="flex items-center gap-2"><span className="h-3 w-3 rounded bg-[#eef04c]" /> Cards</span>
          <span className="flex items-center gap-2"><span className="h-3 w-3 rounded bg-[#0d6e43]" /> Tests</span>
        </div>
      </div>
      <div className="mt-6 grid h-[210px] grid-cols-[auto_1fr] gap-4">
        <div className="grid content-between py-3 text-xs font-bold text-white/42">
          {["18.10", "17.10", "16.10", "15.10", "14.10", "13.10"].map((time) => (
            <span key={time}>{time}</span>
          ))}
        </div>
        <div className="grid grid-cols-5 items-end gap-4">
          {subjects.map((subject) => (
            <div key={subject.short} className="grid gap-3">
              <div className="flex h-36 items-end">
                <div className="grid w-full overflow-hidden rounded-[1.15rem] bg-[#0d6e43]" style={{ height: `${subject.progress + 10}%` }}>
                  <span className="grid place-items-center bg-[#0d6e43] text-xs font-bold">{subject.due}</span>
                  <span className="grid place-items-center bg-[#eef04c] text-xs font-bold text-black">{subject.notes}</span>
                  <span className="grid place-items-center bg-[#18c97b] text-xs font-bold">{subject.cards}</span>
                </div>
              </div>
              <p className="truncate text-center text-sm font-bold text-white/70">{subject.short}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function WeeklyMomentumCard() {
  return (
    <section className="rounded-[1.65rem] bg-white/74 p-5 lg:col-span-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-2">
          <h2 className="text-lg font-black tracking-[-0.055em]">Momentum</h2>
          <HoverHint label="Keeps review velocity ahead of new material creation." />
        </div>
        <div className="flex gap-4 text-xs font-bold text-[#596967]">
          <span className="flex items-center gap-2"><span className="h-3 w-3 rounded bg-[#ff782b]" /> Reviews</span>
          <span className="flex items-center gap-2"><span className="h-3 w-3 rounded bg-[#a9bbb7]" /> Notes</span>
        </div>
      </div>
      <div className="relative mt-6 h-[210px] overflow-hidden rounded-[1.35rem]">
        <svg viewBox="0 0 620 280" className="absolute inset-0 h-full w-full">
          {[42, 84, 126, 168, 210, 252].map((y) => (
            <line key={y} x1="36" x2="596" y1={y} y2={y} stroke="#d9e4e1" strokeDasharray="9 12" />
          ))}
          <path d="M36 218 C130 216 178 218 228 198 C278 178 292 132 350 112 C428 92 474 118 596 72" fill="none" stroke="#ff782b" strokeLinecap="round" strokeWidth="4" />
          <path d="M36 242 C150 242 216 240 286 224 C354 208 376 166 440 160 C506 154 546 128 596 110" fill="none" stroke="#a9bbb7" strokeLinecap="round" strokeWidth="4" />
          <line x1="274" x2="274" y1="22" y2="258" stroke="#080b0b" strokeDasharray="7 7" strokeWidth="2" />
          <circle cx="274" cy="198" r="12" fill="#fff" stroke="#ff782b" strokeWidth="4" />
        </svg>
        <div className="absolute left-[29%] top-[38%] rounded-full bg-black px-4 py-2 text-base font-black text-white">
          37 <span className="text-[#5dff57]">+1.2%</span>
        </div>
      </div>
    </section>
  );
}

function AnalysisDashboard() {
  return (
    <section id="analysis" className="grid gap-5 pt-5">
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_auto] xl:items-end">
        <div>
          <p className="text-xs font-black uppercase tracking-[0.22em] text-[#60716f]">Today / Saturday, May 9</p>
          <h1 className="mt-1 text-4xl font-black leading-none tracking-[-0.085em] sm:text-5xl">Dashboard</h1>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          {topMetrics.map(([value, label, pill]) => (
            <div key={label} className="grid gap-1">
              <div className="flex items-center gap-3">
                <p className="text-4xl font-black tracking-[-0.085em]">{value}</p>
                <span className="rounded-full bg-white px-3 py-1.5 text-xs font-black">{pill}</span>
              </div>
              <p className="text-base font-bold text-[#52605e]">{label}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1">
        {dashboardFilters.map((filter, index) => (
          <button
            key={filter}
            type="button"
            className={`min-h-11 shrink-0 rounded-full border px-5 text-sm font-black ${
              index === 1 ? "border-transparent bg-[#dcfbf7]" : "border-black/55 bg-white/30"
            }`}
          >
            {filter}
            {index === 3 ? <ChevronDown className="ml-2 inline h-4 w-4" strokeWidth={2.4} /> : null}
          </button>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <ReviewFlowCard />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:col-span-4">
          <FocusCard />
          <NotesCoverageCard />
        </div>
        <div className="lg:col-span-4">
          <RecallMatrixCard />
        </div>
        <SubjectLoadCard />
        <WeeklyMomentumCard />
      </div>
    </section>
  );
}

function StudyPreview() {
  return (
    <section id="study" className="grid gap-5 border-t border-black/8 pt-9">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-black uppercase tracking-[0.22em] text-[#60716f]">Study page preview</p>
          <h2 className="mt-1 text-4xl font-black tracking-[-0.08em]">Study</h2>
        </div>
        <div className="flex gap-2">
          {["Flashcards", "Notes", "Files"].map((label, index) => (
            <span key={label} className={`rounded-full px-4 py-2 text-sm font-black ${index === 0 ? "bg-black text-white" : "bg-white/70"}`}>
              {label}
            </span>
          ))}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
        <article className="rounded-[1.65rem] bg-white/74 p-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <h3 className="text-xl font-black tracking-[-0.06em]">Review Queue</h3>
              <HoverHint label="Study owns flashcards, notes, PDF reading, and course directions." />
            </div>
            <BookOpenCheck className="h-5 w-5 text-[#60706d]" strokeWidth={2.4} />
          </div>
          <div className="mt-5 grid gap-3">
            {studyCards.map(([title, due, state]) => (
              <div key={title} className="grid gap-3 rounded-[1.25rem] bg-[#eff7f5] p-4 sm:grid-cols-[1fr_auto_auto] sm:items-center">
                <p className="text-lg font-black tracking-[-0.045em]">{title}</p>
                <span className="rounded-full bg-white px-4 py-2 text-sm font-black">{due}</span>
                <span className="rounded-full bg-black px-4 py-2 text-sm font-black text-white">{state}</span>
              </div>
            ))}
          </div>
        </article>

        <article className="rounded-[1.65rem] bg-[#dff6f2] p-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <h3 className="text-xl font-black tracking-[-0.06em]">Notebook Shelf</h3>
              <HoverHint label="Notes and PDFs sit together, with the reader opening in the same study surface." />
            </div>
            <FolderOpen className="h-5 w-5 text-[#60706d]" strokeWidth={2.4} />
          </div>
          <div className="mt-5 grid gap-3">
            {files.map(([title, type, storage]) => (
              <div key={title} className="flex items-center justify-between gap-4 rounded-[1.15rem] bg-white/64 px-4 py-3">
                <div className="flex min-w-0 items-center gap-3">
                  <FileText className="h-5 w-5 shrink-0" strokeWidth={2.4} />
                  <div className="min-w-0">
                    <h4 className="truncate text-lg font-black tracking-[-0.04em]">{title}</h4>
                    <p className="text-xs font-bold text-[#596967]">{type}</p>
                  </div>
                </div>
                <span className="shrink-0 rounded-full bg-white px-3 py-1.5 text-xs font-black">{storage}</span>
              </div>
            ))}
          </div>
        </article>
      </div>
    </section>
  );
}

function AiStudioPreview() {
  return (
    <section id="ai-studio" className="grid gap-5 border-t border-black/8 pt-9">
      <div>
        <p className="text-xs font-black uppercase tracking-[0.22em] text-[#60716f]">Generator preview</p>
        <h2 className="mt-1 text-4xl font-black tracking-[-0.08em]">AI Studio</h2>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {[
          ["Generate notes", "Gemini idle", "Long-form notes from source PDFs"],
          ["Generate flashcards", "Groq ready", "Fast recall cards from selected chapters"],
          ["Provider routing", "OpenRouter fallback", "Switch agents when one is under load"],
        ].map(([title, state, hint], index) => (
          <article key={title} className={`rounded-[1.65rem] p-5 ${index === 1 ? "bg-black text-white" : index === 2 ? "bg-[#fcffe8]" : "bg-white/74"}`}>
            <div className="flex items-start justify-between gap-3">
              <span className={`rounded-full px-3 py-1.5 text-xs font-black ${index === 1 ? "bg-white/12" : "bg-[#dff6f2]"}`}>
                {state}
              </span>
              {index === 1 ? <Sparkles className="h-5 w-5" strokeWidth={2.4} /> : <WandSparkles className="h-5 w-5" strokeWidth={2.4} />}
            </div>
            <h3 className="mt-10 text-3xl font-black leading-none tracking-[-0.075em]">{title}</h3>
            <div className="mt-5">
              <HoverHint dark={index === 1} label={hint} />
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

function AccountPreview() {
  return (
    <section id="account" className="grid gap-5 border-t border-black/8 pt-9">
      <div>
        <p className="text-xs font-black uppercase tracking-[0.22em] text-[#60716f]">Separate account page preview</p>
        <h2 className="mt-1 text-4xl font-black tracking-[-0.08em]">Sign in</h2>
      </div>

      <div className="grid gap-4 rounded-[1.9rem] bg-black p-4 text-white lg:grid-cols-[0.9fr_1.1fr]">
        <div className="flex min-h-[320px] flex-col justify-between rounded-[1.45rem] bg-[#101414] p-5">
          <div>
            <LogoMark />
            <h3 className="mt-8 max-w-sm text-4xl font-black leading-none tracking-[-0.085em]">Your study data, your profile.</h3>
          </div>
          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
            {[
              ["OTP", "Email verified"],
              ["Drive", "User-owned"],
              ["Private", "Per profile"],
            ].map(([title, body]) => (
              <div key={title} className="rounded-[1.1rem] bg-white/10 px-4 py-3">
                <p className="text-lg font-black">{title}</p>
                <p className="text-xs font-bold text-white/50">{body}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-[1.45rem] bg-[#eff7f5] p-5 text-black">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-black uppercase tracking-[0.2em] text-[#647471]">Welcome</p>
              <h3 className="mt-1 text-3xl font-black tracking-[-0.07em]">Continue to Study Atlas</h3>
            </div>
            <div className="grid h-12 w-12 place-items-center rounded-full bg-white">
              <LockKeyhole className="h-5 w-5" strokeWidth={2.4} />
            </div>
          </div>
          <div className="mt-6 grid grid-cols-2 rounded-full bg-white/62 p-1 text-sm font-black">
            <button type="button" className="rounded-full bg-black px-4 py-3 text-white">Sign in</button>
            <button type="button" className="rounded-full px-4 py-3 text-[#596967]">Create account</button>
          </div>
          <div className="mt-5 grid gap-3">
            <label className="grid gap-2 rounded-[1.25rem] bg-white px-4 py-3">
              <span className="flex items-center gap-2 text-xs font-black uppercase tracking-[0.16em] text-[#60716f]">
                <Mail className="h-4 w-4" strokeWidth={2.4} /> Email
              </span>
              <span className="text-sm font-bold text-[#111414]">student@studyatlas.online</span>
            </label>
            <label className="grid gap-2 rounded-[1.25rem] bg-white px-4 py-3">
              <span className="flex items-center gap-2 text-xs font-black uppercase tracking-[0.16em] text-[#60716f]">
                <LockKeyhole className="h-4 w-4" strokeWidth={2.4} /> Password
              </span>
              <span className="text-sm font-bold tracking-[0.22em] text-[#111414]">••••••••••••</span>
            </label>
            <button type="button" className="mt-1 rounded-[1.25rem] bg-black px-5 py-4 text-sm font-black text-white">
              Continue
            </button>
            <button type="button" className="rounded-[1.25rem] border border-black/20 px-5 py-4 text-sm font-black">
              <span className="inline-flex items-center gap-2">
                <UserPlus className="h-4 w-4" strokeWidth={2.4} /> Send OTP to create account
              </span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

export default function UiLabPage() {
  return (
    <main className="min-h-screen bg-[#eff7f5] text-black">
      <TopNav />
      <div className="mx-auto grid w-full max-w-[1520px] gap-9 px-4 pb-12 sm:px-6 lg:px-8">
        <AnalysisDashboard />
        <StudyPreview />
        <AiStudioPreview />
        <AccountPreview />
      </div>
    </main>
  );
}
