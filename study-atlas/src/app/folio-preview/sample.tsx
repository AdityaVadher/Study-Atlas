"use client";

import { useState } from "react";
import { ArrowRight, BookOpen, CalendarDays, ChevronDown, ChevronRight, Eye, FileText, Folder, FolderPlus, LayoutGrid, List, Maximize2, Notebook, PanelRight, Play, Search, Star, X } from "lucide-react";
import { ReviewSubjects } from "@/components/review-subjects";
import { studySubjectOptions } from "@/lib/study-subjects";
import "@/components/folio-notes.css";
import "@/components/folio-session.css";
import "@/components/review-paper.css";
import "./sample.css";

const subjects = studySubjectOptions();
const destinations = ["Today", "Notes", "Calendar", "Focus", "Cards"] as const;
type View = typeof destinations[number];
const examples: Record<string, [string, string, string]> = {
  afm: ["When does a long forward gain value?", "When the forward price for the same date rises above the agreed price.", "Forward contracts"],
  fr: ["What is the recoverable amount?", "The higher of value in use and fair value less costs of disposal.", "Cash flow examples"],
  audit: ["What is a test of controls?", "An audit procedure that tests the operating effectiveness of controls.", "Audit sampling"],
  dt: ["What is withholding tax?", "Tax deducted at source.", "Tax deducted at source"],
  idt: ["What does input tax credit offset?", "Eligible output tax liability.", "Input tax credit"],
  ibs: ["What belongs in a recommendation?", "A decision, evidence and key risks.", "Structuring a recommendation"],
};
const durations = [["Classic",25,5],["Deep Work",50,10],["Exam Sprint",90,15]] as const;

export function FolioSample() {
  const [view, setView] = useState<View>("Today");
  const [scope, setScope] = useState("all");
  const [answers, setAnswers] = useState<string[]>([]);
  const [rated, setRated] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [query, setQuery] = useState("");
  const [reading, setReading] = useState(false);
  const [notesGrid, setNotesGrid] = useState(false);
  const [duration, setDuration] = useState(25);
  const [seconds, setSeconds] = useState(1500);
  const [clock, setClock] = useState<ReturnType<typeof setInterval>>();
  const [today, setToday] = useState(17);
  const [panel, setPanel] = useState<"review" | "focus" | "sample" | "more" | null>(null);
  const subject = subjects.find(item => item.key === scope);
  const subjectKey = subject?.key ?? "fr";
  const scoped = view === "Notes" || view === "Focus" || view === "Cards";
  const changeScope = (key: string) => { setScope(key); setReading(false); setNote(""); setQuery(""); };
  const open = (next: View) => { setView(next); changeScope("all"); setPanel(null); };
  const card = examples[subjectKey];
  const revealed = answers.includes(subjectKey);
  const complete = rated.includes(subjectKey);
  const reveal = () => setAnswers(previous => previous.includes(subjectKey) ? previous : [...previous, subjectKey]);
  const entries = subject ? (subjectKey === "fr" ? ["Cash flow examples", "Lease accounting"] : [card[2]]) : ["Audit sampling", "Cash flow examples", "Lease accounting", "Valuation formulas"];
  const filtered = entries.filter(item => item.toLowerCase().includes(query.trim().toLowerCase()));
  const selected = filtered.includes(note) ? note : filtered[0] ?? "";
  const isText = selected === "Lease accounting";
  const takeSubject = (key: string) => { if (!clock || view !== "Focus") changeScope(key); };
  const toggle = () => {
    if (clock) { clearInterval(clock); setClock(undefined); return; }
    const id = setInterval(() => setSeconds(previous => {
      if (previous <= 1) { clearInterval(id); setClock(undefined); }
      return Math.max(0, previous - 1);
    }), 1000);
    setClock(id);
  };
  const time = String(Math.floor(seconds / 60)).padStart(2, "0") + ":" + String(seconds % 60).padStart(2, "0");
  const setPreset = (minutes: number) => { if (!clock) { setDuration(minutes); setSeconds(minutes * 60); } };
  const rack = <ReviewSubjects subjects={subjects} selected={scope} onSelect={takeSubject} disabled={view === "Focus" && !!clock} />;
  const attrs = { "data-subject": scope, "data-paper-palette": subject?.icon };
  const heading = subject?.name ?? "Untitled session";

  return <div className="relative z-10 atlas-workspace atlas-desk folio-sample flex min-h-dvh flex-col">
    <header className="atlas-header folio-header">
      <div className="atlas-top folio-top">
        <button className="folio-brand flex min-h-12 items-center" onClick={() => open("Today")}>
          <span className="study-atlas-logo" aria-hidden /><span className="atlas-wordmark">Study Atlas</span>
        </button>
        <div className="folio-pages"><nav className="atlas-nav" aria-label="Primary navigation">
          <div className="atlas-links">{destinations.map(page => <button key={page} type="button" className="sample-destination"
            aria-current={view === page ? "page" : undefined} onClick={() => open(page)}>{page}</button>)}</div>
          <button className="folio-more-trigger" onClick={() => setPanel("more")}>More <ChevronDown size={14} /></button>
        </nav></div>
        <span className="sample-label">Sample preview</span>
      </div>
    </header>
    <main id="atlas-main" className="mx-auto grid w-full max-w-[1440px] flex-1 content-start gap-5 px-4 pb-5 pt-6 sm:px-6 lg:px-8">
    <section className="app-content">
      {!scoped && <div className="study-home folio-today">
        <header className="page-heading"><h1 className="headline">{view === "Today" ? <Star aria-hidden fill="currentColor" /> : <CalendarDays aria-hidden />}{view}</h1>
          {view === "Today" && <button onClick={() => open("Calendar")} className="date-link">Thursday, 17 December</button>}</header>
        {view === "Today" ? <section className="sample-today" aria-label="Study actions">
          <div className="sample-agenda">
            <button onClick={() => { open("Notes"); setScope("audit"); setNote("Audit sampling"); setReading(true); }}><BookOpen size={20} /><span><small>Continue studying</small><strong>Audit sampling</strong><small>Page 2</small></span><ArrowRight size={17} /></button>
            <button onClick={() => open("Cards")}><Notebook size={20} /><span><strong>Review 6 cards</strong><small>One sample card per subject</small></span><ArrowRight size={17} /></button>
            <button onClick={() => open("Focus")}><Play size={20} /><span><strong>Start a focus session</strong><small>25 minutes</small></span><ArrowRight size={17} /></button>
          </div>
        </section> : <section className="sample-month" aria-label="December 2026">
          <h2>December 2026</h2>
          <div className="sample-month-grid">{["Mon","Tue","Wed","Thu","Fri","Sat","Sun"].map(day => <span key={day}>{day}</span>)}
            <span aria-hidden />{Array.from({length:31},(_,i) => <button key={i} aria-label={String(i+1)+" December"} aria-pressed={today===i+1} onClick={()=>setToday(i+1)}>{i+1}</button>)}
          </div>
          <p>{today===17 ? "17 December · Revisit Audit sampling" : today + " December · No sample tasks"}</p>
        </section>}
      </div>}
      {view === "Cards" && <div className="folio-flashcards"><div className="review-session">
        <section className="recall-paper study-paper-surface" {...attrs}>
          <div className="recall-stage">
            <button className="recall-context" aria-label="Review options" onClick={()=>setPanel("review")}><span id="card-context">{subject?.name ?? subjects[1].name} · 1 of 1</span><ChevronDown size={16}/></button>
            <div className="recall-scroll">
              {complete ? <div className="recall-empty grid justify-items-center"><h2>All caught up for now</h2><button className="action" onClick={()=>{ setRated(previous=>previous.filter(k=>k!==subjectKey)); setAnswers(previous=>previous.filter(k=>k!==subjectKey)); }}>Replay sample card</button></div> :
                <button className="recall-content" onClick={reveal} aria-label={revealed?"Answer shown":"Reveal card"}>
                  <span id="study-question">{card[0]}</span>{revealed && <span id="study-answer">{card[1]}</span>}
                </button>}
            </div>
            <div className="recall-actions">{!complete && (revealed ? ["Again","Hard","Good","Easy"].map(label=>
              <button key={label} className={label==="Good"?"primary":""} onClick={()=>setRated(previous=>[...previous,subjectKey])}>{label}</button>) :
              <button className="primary" onClick={reveal}>Show answer</button>)}</div>
          </div>{rack}
        </section>
      </div></div>}
      {view === "Notes" && <section className="notes-home study-notes folio-notes study-paper-surface" data-list={!notesGrid} {...attrs}>
        <div className="folio-notes-workspace">
          <section className="folio-note-index" aria-label="Notes and folders">
            <div className="note-index-tools">
              <label className="notes-search"><Search size={17}/><input type="search" aria-label="Filter all notes and folders" value={query} onChange={event=>{setQuery(event.target.value);setReading(false);}} placeholder="Filter notes" /></label>
              <button className="note-new-folder" aria-label="New folder" onClick={()=>setPanel("sample")}><FolderPlus size={19}/></button>
              <button className="sample-add" aria-label="Add Note" onClick={()=>setPanel("sample")}>+</button>
            </div>
            <div className="flex items-center justify-between">
              <nav aria-label="Folder path"><button type="button" onClick={()=>changeScope("all")}>My folders</button></nav>
              <div className="view-switch" role="group" aria-label="Notes view">
                <button aria-label="Grid view" aria-pressed={notesGrid} onClick={()=>setNotesGrid(true)}><LayoutGrid size={17}/></button>
                <button aria-label="List view" aria-pressed={!notesGrid} onClick={()=>setNotesGrid(false)}><List size={18}/></button>
              </div>
            </div>
            {!query && subjectKey === "fr" && <ul className="folder-grid"><li><a href="#fr-revision" onClick={e=>{e.preventDefault();changeScope("fr");setQuery("Cash flow");}}><Folder size={20}/><span><strong>FR revision</strong><small>1 item</small></span><ChevronRight size={16}/></a></li></ul>}
            <h2>{subject?"Subject notes":"Notes"} <small>{filtered.length}</small></h2>
            <ul className="document-grid">{filtered.map(title => <li key={title} data-selected={title===selected}>
              <a href="#sample-note" onClick={e=>{e.preventDefault();setNote(title);setReading(true);}} aria-label={title}>
                <span className="file-symbol">{title==="Lease accounting"?<Notebook size={20}/>:<FileText size={20}/>}</span>
                <span><strong>{title}</strong><small>{title==="Cash flow examples"?"PDF · 2 pages · FR revision":title==="Lease accounting"?"Notebook · My folders":"PDF · My folders"}</small></span>
              </a>
              <button className="folio-inspect" title="Show details" aria-pressed={title===selected} aria-label={"Show details for "+title} onClick={()=>{setNote(title);setReading(false);}}><PanelRight size={16}/></button>
            </li>)}</ul>
          </section>
          <aside className="folio-note-detail" aria-label="Document details"><article className="folio-note-sheet">
            {selected ? <><div className="folio-detail-kicker"><FileText size={17}/>{isText?"Notebook":"PDF"} · {selected==="Cash flow examples"?"FR revision":"My folders"}</div>
              <h2>{selected}</h2><p className="folio-detail-meta">{selected==="Audit sampling"?"Page 2 of 2 · Last opened":isText?"Notebook":"2 pages"}</p>
              <div className="folio-detail-actions">
                <button className="folio-open-note" onClick={()=>setReading(true)}><BookOpen size={16}/> Open note <ArrowRight size={16}/></button>
                {!isText && <button className="folio-preview-note" aria-expanded={reading} onClick={()=>setReading(value=>!value)}><Eye size={16}/> {reading?"Hide preview":selected==="Audit sampling"?"Preview page 2":"Preview page 1"}</button>}
              </div>
              {reading && <article id="sample-note" className="sample-document"><small>Illustrative notes • Page {selected==="Audit sampling"?2:1}</small><h3>{selected}</h3><p>{selected==="Cash flow examples"?"Separate cash receipts and payments from accrued income and expenses.": selected==="Audit sampling"?"Sampling starts with the assertion the auditor is testing.":card[1]}</p></article>}</> : <p className="folio-detail-meta">No notes match this filter.</p>}
          </article></aside>
        </div>
        <div className="subject-bottom-dock">{rack}</div>
      </section>}
      {view === "Focus" && <section className="focus-room folio-focus study-focus-paper study-paper-surface" {...attrs}>
        <div className="focus-session"><h1>{heading}</h1><button className="text-sm underline" onClick={()=>setPanel("sample")}>{subject?"Change task":"Choose a task"}</button>
          <div className="focus-clock" role="timer" aria-label="Time remaining">{time}</div>
          <div className="focus-play"><button className="action" onClick={toggle}><Play size={18}/> {clock?"Pause":seconds===duration*60?"Start focus":"Resume"}</button><button className="focus-expand" aria-label="Full focus" onClick={()=>setPanel("focus")}><Maximize2 size={18}/></button></div>
        </div>
        <div className="focus-setup"><p className="text-sm">{duration} min focus · {durations.find(p=>p[1]===duration)?.[2]??5} min break</p>
          <div className="mt-3 flex flex-wrap justify-center gap-1 text-sm">{durations.map(([name,m,b])=><button key={name} disabled={!!clock} aria-pressed={duration===m} onClick={()=>setPreset(m)}>{name} · {m}/{b}</button>)}<button onClick={()=>setPanel("sample")}>Custom duration</button></div>
        </div>
        <div className="subject-bottom-dock">{rack}</div>
      </section>}
    </section>
    </main>
    <footer className="atlas-footer sample-footer"><div>Design preview · Sample data only · Nothing is saved or written to your account.</div></footer>
    {panel && <dialog ref={element=>{if(element && !element.open) element.showModal();}} aria-label={panel==="focus"?"Full focus":panel==="review"?"Review options":"About this preview"}
      className={panel==="focus"?"sample-full recall-options":"recall-options"} onClose={()=>setPanel(null)}>
      <div className="flex items-center justify-between gap-4">
        <h2>{panel==="focus"?heading:panel==="review"?"Today’s review":panel==="more"?"More destinations":"Sample preview"}</h2>
        <button aria-label="Close" onClick={()=>setPanel(null)}><X size={18}/></button>
      </div>
      {panel==="focus" ? <div className="focus-session"><div className="focus-clock">{time}</div><button className="action" onClick={toggle}>{clock?"Pause":"Start focus"}</button></div> :
        panel==="review" ? <p>Sample deck · 1 card. Change subjects in the dock to see a different example. Your real cards and review schedule are not connected.</p> :
        panel==="more" ? <p>Library, Course Track, Analysis and Ask AI are only available in the signed-in Study Atlas app, not this sample preview.</p> :
        <p>This is a disposable design preview. Uploads, editing and writing to an account are turned off.</p>}
    </dialog>}
  </div>;
}
