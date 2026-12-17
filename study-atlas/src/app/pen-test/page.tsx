"use client";

import { useRef, useState, type PointerEvent } from "react";
import { penButton } from "@/lib/pen-button";

type Row = { line: string; count: number };

/** Shows exactly what a pen or finger sends, so any stylus can be diagnosed from a screenshot. */
export default function PenTest() {
  const [rows, setRows] = useState<Row[]>([]);
  const hover = useRef<number | null>(null);
  const [seen, setSeen] = useState(false);
  const [kinds, setKinds] = useState<string[]>([]);

  function log(line: string) {
    setRows((prev) => (prev[0]?.line === line
      ? [{ line, count: prev[0].count + 1 }, ...prev.slice(1)]
      : [{ line, count: 1 }, ...prev.slice(0, 39)]));
  }
  function record(e: PointerEvent) {
    if (penButton(e, hover)) setSeen(true);
    setKinds((prev) => (prev.includes(e.pointerType) ? prev : [...prev, e.pointerType]));
    const size = Math.round(Math.max(e.width, e.height));
    log(`${e.pointerType} ${e.type.slice(7)} · button ${e.button} · buttons ${e.buttons} · pressure ${e.pressure.toFixed(2)} · size ${size} · tilt ${e.tiltX}/${e.tiltY}`);
  }
  const copy = () => void navigator.clipboard?.writeText(
    [navigator.userAgent, ...rows.map((row) => row.line + (row.count > 1 ? ` ×${row.count}` : ""))].join("\n"));

  return (
    <main className="mx-auto max-w-xl space-y-4 p-5">
      <h1 className="text-2xl font-bold">Pen test</h1>
      <p>Write a short line in the box with your pen, then hover and press the side button if it has one. Take a screenshot of this page and send it over.</p>
      <div className="grid min-h-56 touch-none select-none place-items-center rounded-2xl border-2 border-dashed bg-[var(--card)] p-4 text-center"
        onPointerDown={record} onPointerMove={record} onPointerUp={record}
        onPointerLeave={(e) => penButton(e, hover)} onPointerCancel={record} onContextMenu={(e) => e.preventDefault()}
        onTouchStart={(e) => {
          const t = e.nativeEvent.touches[0] as (globalThis.Touch & { touchType?: string }) | undefined;
          log(`touchstart · touches ${e.touches.length} · radius ${Math.round(t?.radiusX ?? 0)} · force ${(t?.force ?? 0).toFixed(2)} · type ${t?.touchType ?? "-"}`);
        }}>
        <strong role="status">
          {seen ? "Side button detected" : rows.length ? "Pointer detected · no side button yet" : "Waiting for pen"}
        </strong>
      </div>
      <p className="text-sm">Reported as: <strong>{kinds.join(", ") || "nothing yet"}</strong></p>
      <div className="flex gap-2">
        <button className="rounded-xl bg-[var(--card)] px-4 py-3" onClick={() => { hover.current = null; setSeen(false); setRows([]); setKinds([]); }}>Reset test</button>
        <button className="rounded-xl bg-[var(--card)] px-4 py-3" onClick={copy}>Copy log</button>
      </div>
      <p className="break-all font-mono text-[11px] opacity-70">{rows.length ? navigator.userAgent : ""}</p>
      <ol className="font-mono text-xs leading-6">
        {rows.map((row, index) => <li key={index}>{row.line}{row.count > 1 ? ` ×${row.count}` : ""}</li>)}
      </ol>
    </main>
  );
}
