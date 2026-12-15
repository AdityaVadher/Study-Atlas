"use client";

import { useRef, useState, type PointerEvent } from "react";
import { penButton } from "@/lib/pen-button";

export default function PenTest() {
  const [events, setEvents] = useState<string[]>([]);
  const hover = useRef<number | null>(null);
  const [seen, setSeen] = useState(false);

  function record(e: PointerEvent) {
    if (penButton(e, hover)) setSeen(true);
    const line = `${e.pointerType} ${e.type.slice(7)} · button ${e.button} · buttons ${e.buttons}`;
    setEvents(prev => prev[0] === line ? prev : [line, ...prev.slice(0, 5)]);
  }

  return (
    <main className="mx-auto max-w-xl space-y-4 p-5">
      <h1 className="text-2xl font-bold">S Pen button test</h1>
      <p>Hover over the box and press the side button. If nothing changes, hold the button and tap inside the box.</p>
      <div className="grid min-h-48 touch-none select-none place-items-center rounded-2xl border-2 border-dashed bg-[var(--card)] p-4 text-center"
        onPointerDown={record} onPointerMove={record} onPointerUp={record}
        onPointerLeave={e => penButton(e, hover)} onPointerCancel={record} onContextMenu={e => e.preventDefault()}>
        <strong role="status">{seen ? "Side button detected" : events.length ? "Pointer detected · no side button yet" : "Waiting for pen"}</strong>
      </div>
      <button className="rounded-xl bg-[var(--card)] px-4 py-3" onClick={() => { hover.current = null; setSeen(false); setEvents([]); }}>Reset test</button>
      <ol className="font-mono text-xs leading-6">
        {events.map((line, index) => <li key={index}>{line}</li>)}
      </ol>
    </main>
  );
}
