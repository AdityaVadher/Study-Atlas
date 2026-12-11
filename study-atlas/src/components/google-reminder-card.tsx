"use client";

import { CalendarPlus } from "lucide-react";
import { useState } from "react";

function toGoogleDate(date: Date) {
  const pad = (value: number) => String(value).padStart(2, "0");

  return [
    date.getFullYear(),
    pad(date.getMonth() + 1),
    pad(date.getDate()),
    "T",
    pad(date.getHours()),
    pad(date.getMinutes()),
    pad(date.getSeconds()),
  ].join("");
}

export function GoogleReminderCard() {
  const [time, setTime] = useState("19:00");
  const [duration, setDuration] = useState("30");

  function openCalendarReminder() {
    const now = Date.now();
    const [hours, minutes] = time.split(":").map(Number);
    const start = new Date(now);
    start.setHours(hours || 19, minutes || 0, 0, 0);
    if (start.getTime() < now) {
      start.setDate(start.getDate() + 1);
    }

    const end = new Date(start);
    end.setMinutes(end.getMinutes() + Number(duration || 30));

    const params = new URLSearchParams({
      action: "TEMPLATE",
      text: "Study Atlas flashcard review",
      details: "Daily spaced-repetition session from Study Atlas.",
      dates: `${toGoogleDate(start)}/${toGoogleDate(end)}`,
      recur: "RRULE:FREQ=DAILY",
      ctz: Intl.DateTimeFormat().resolvedOptions().timeZone,
    });

    window.open(`https://calendar.google.com/calendar/render?${params.toString()}`, "_blank", "noopener,noreferrer");
  }

  return (
    <section className="rounded-[1.25rem] border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] p-5">
      <div className="flex items-center gap-3">
        <CalendarPlus className="h-5 w-5 text-[color:var(--accent)]" />
        <h3 className="text-xl font-semibold">Google reminder</h3>
      </div>
      <p className="mt-3 text-sm leading-6 text-[color:var(--foreground-soft)]">
        Create a daily Google Calendar reminder for flashcards. This opens Google Calendar with the event prefilled.
      </p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1.5">
          <span className="text-xs font-bold uppercase tracking-[0.16em] text-[color:var(--muted)]">
            Time
          </span>
          <input
            type="time"
            value={time}
            onChange={(event) => setTime(event.target.value)}
            className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-3 py-2 text-sm"
          />
        </label>
        <label className="grid gap-1.5">
          <span className="text-xs font-bold uppercase tracking-[0.16em] text-[color:var(--muted)]">
            Minutes
          </span>
          <input
            type="number"
            min="10"
            max="180"
            value={duration}
            onChange={(event) => setDuration(event.target.value)}
            className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] px-3 py-2 text-sm"
          />
        </label>
      </div>
      <button
        type="button"
        onClick={openCalendarReminder}
        className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[color:var(--accent)] px-4 py-3 text-sm font-semibold text-white"
      >
        <CalendarPlus className="h-4 w-4" />
        Add daily reminder
      </button>
    </section>
  );
}
