"use client";

import { useState } from "react";
import { CalendarDays, ChevronRight } from "lucide-react";
import Link from "next/link";
import { DayPlanner } from "./day-planner";
import type { ComponentProps } from "react";

type Day = Pick<
  ComponentProps<typeof DayPlanner>,
  "days" | "date" | "sessions"
> & {
  label: string;
  number: string;
  long: string;
  revision?: string | null;
};

export function WeekPlanner({ owner, week }: { owner: string; week: Day[] }) {
  const [index, select] = useState(0);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const today = week[0].date;
  const current = week[index];
  return (
    <div className="week-planner folio-card">
      <div className="week-dates" role="group" aria-label="Next seven days">
        {week.map((d, i) => {
          const open = d.days.reduce(
            (n, day) =>
              n +
              (day.openIds ?? day.tasks.filter((task) => !task.completed))
                .length,
            0,
          );
          return (
            <button
              key={d.date}
              aria-current={i === 0 ? "date" : undefined}
              aria-pressed={index === i}
              aria-label={d.long + ", " + open + " open tasks"}
              title={d.long}
              onClick={() => select(i)}
            >
              <small>{d.label}</small>
              <span>{d.number}</span>
              {open > 0 && <i />}
            </button>
          );
        })}
      </div>
      {current.revision && (
        <p className="revision-line">Revision · {current.revision}</p>
      )}
      <DayPlanner
        key={current.date}
        owner={owner}
        today={today}
        {...current}
        initialDraft={drafts[current.date]}
        onDraft={(value) =>
          setDrafts((previous) => ({ ...previous, [current.date]: value }))
        }
        heading={index ? current.long : undefined}
      />
      <Link className="agenda-calendar" href={"/calendar?day=" + current.date}>
        <CalendarDays size={15} />
        Open calendar
        <ChevronRight size={14} />
      </Link>
    </div>
  );
}
