"use client";

import { ArrowRight, Check } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { saveWelcome } from "./save";

export function Welcome({owner, initialName}: {owner: string; initialName: string}) {
  const router = useRouter();
  const [minutes, choose] = useState<number>();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <main className="atlas-desk welcome-page">
      <section className="welcome-sheet">
        <div className="welcome-note">
          <svg aria-hidden="true" width="74" height="58" viewBox="0 0 74 58" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 21 Q20 16 33 26 Q48 15 67 19 L69 47 Q49 44 35 53 Q19 43 5 48 Z M33 26 L35 52 M11 28 Q20 26 27 31 M12 35 L24 37 M42 29 Q49 25 60 26 M43 36 L55 33 M33 15 Q17 6 27 4 Q32 3 33 9 Q39 -1 43 5 Q46 9 33 15"/>
          </svg>
          <h1>Welcome to<br/>Study Atlas.</h1>
          <p>I built this for the days when the syllabus feels huge and you’re not quite sure where to start.</p>
          <p>One page, one question, one quiet stretch of time. That counts, too.</p>
          <p>I’m glad you’re here.</p>
          <span className="signature">your dev ♡</span>
        </div>
        <form onSubmit={event => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          const tour = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") !== "today";
          start(async () => {
            try {
              const message = await saveWelcome(owner, {name: data.get("name"), minutes});
              if (message) return setError(message);
              router.replace(tour ? "/?tour=1" : "/");
            } catch { setError("Connection interrupted. Try again or skip for now."); }
          });
        }}>
          <label>What should we call you?
            <input name="name" autoComplete="given-name" defaultValue={initialName} maxLength={80} placeholder="Your name (optional)" />
          </label>
          <fieldset>
            <legend>How much time feels doable each day?</legend>
            <div>
              {[25,60,120].map(n => <button type="button" key={n} aria-pressed={minutes===n}
                onClick={()=>choose(minutes===n ? undefined : n)}>
                {minutes===n && <Check size={15}/>}{n===25 ? "25 min" : n/60+" hr"}
              </button>)}
            </div>
            <small>This sets your daily focus goal on Today. You can change it anytime in Settings.</small>
          </fieldset>
          {error && <p role="alert">{error}</p>}
          <div className="welcome-actions">
            <button disabled={pending} className="action" value="tour">Take the quick tour <ArrowRight size={17}/></button>
            <button disabled={pending} value="today">Save and go to Today</button>
            <button disabled={pending} type="button" onClick={()=>router.replace("/")}>Skip setup</button>
          </div>
        </form>
      </section>
    </main>
  );
}
