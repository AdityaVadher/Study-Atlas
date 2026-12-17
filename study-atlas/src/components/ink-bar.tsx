"use client";

import { useEffect, useRef, useState } from "react";
import { Undo2, Redo2, Repeat2, Lasso, SlidersHorizontal, RectangleHorizontal, Circle, Minus, Pencil, Star, Hand, Eraser, Check, X, Crop, Crosshair } from "lucide-react";
import {
  defaults,
  selectedInk,
  type Shape,
  type Toolbox,
  type EraserMode,
  type Presets,
} from "@/lib/ink-tools";
import type { Stroke } from "@/lib/reader-types";

export type Tool = Stroke["tool"] | "Lasso" | "Clip" | "Scroll" | "Eraser";
const palette = [
  "#19212e",
  "#526174",
  "#2563eb",
  "#00a4dc",
  "#7042b5",
  "#e13853",
  "#fa762c",
  "#ffdc00",
  "#25dd8a",
  "#ff619a",
];
function Nib({ tool, colour }: { tool: Stroke["tool"]; colour: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      width="30"
      height="30"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinejoin="round"
      strokeLinecap="round"
      aria-hidden="true"
    >
      {tool === "Pen" ? (
        <>
          <path d="M6 23 9 16 22 3q1-1 2 0l4 4q1 1 0 2L15 22 6 25Z" />
          <path d="m18 7 6 6M9 16l6 6M6 25l5-5" />
          <path d="m11 16 7-7 4 4-7 7Z" stroke="none" fill={colour} />
        </>
      ) : (
        <>
          <path d="m7 19 3-5L22 2l8 8-12 12-5 2-6-5Z" />
          <path d="m10 14 8 8M8 20l-5 5h8l2-2Z" fill={colour} />
          <path d="m12 14 9-9 6 6-9 9Z" stroke="none" fill={colour} />
        </>
      )}
      <path d="M4 29h24" stroke={colour} strokeWidth="3.6" />
    </svg>
  );
}

export function InkBar({
  tool,
  setTool,
  styles,
  setStyles,
  drawing,
  eraserMode,
  setEraserMode,
  shape, setShape,
  selectionControls,
  clipControls,
  cyclePen,
  undo,
  redo,
}: {
  tool: Tool;
  setTool: (t: Tool) => void;
  styles: Toolbox;
  setStyles: (v: Toolbox) => void;
  drawing: boolean;
  eraserMode: EraserMode;
  setEraserMode: (mode: EraserMode) => void;
  shape: Shape;
  setShape: (s: Shape) => void;
  selectionControls: React.ReactNode;
  /** Rectangle clipping is offered only where a side note can receive clips. */
  clipControls?: React.ReactNode;
  cyclePen?: () => void;
  undo?: () => void;
  redo?: () => void;
}) {
  const brush = tool === "Pen" || tool === "Highlight" ? tool : null;
  // The pen controls stay in place, greyed out, while erasing so the toolbar never jumps.
  const erasing = tool === "Eraser";
  const [panel, setPanel] = useState<"width" | "colour" | "options" | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const active = styles[brush ?? "Pen"];
  const ink = selectedInk(active);
  const pen = brush === "Pen";
  const favourites = active.favourites ?? [];
  const pair = active.colour * 3 + active.width;
  const modes = { Freehand: Pencil, Line: Minus, Rectangle: RectangleHorizontal, Ellipse: Circle };
  const Options = pen && shape !== "Freehand" ? modes[shape] : SlidersHorizontal;
  useEffect(() => {
    if (!panel) return;
    const outside = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setPanel(null);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPanel(null);
    };
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("keydown", escape);
    };
  }, [panel]);
  function change(update: Partial<Presets>) {
    if (brush) setStyles({ ...styles, [brush]: { ...active, ...update } });
  }
  function select(kind: "colour" | "width", i: number) {
    if (active[kind] === i) setPanel(panel === kind ? null : kind);
    else {
      setPanel(null);
      change({ [kind]: i });
    }
  }
  function tint(colour: string) {
    change({
      colours: active.colours.map((c, i) => (i === active.colour ? colour : c)),
    });
  }
  const keyClass =
    "size-11 grid place-items-center rounded-xl hover:bg-current/5 disabled:opacity-30";
  return (
    <div
      ref={root}
      data-ink-bar
      className="relative w-full border-t border-[var(--border-soft)] pt-1"
    >
      <div className="flex flex-wrap justify-center gap-y-1 sm:gap-x-3 items-center">
        <div className="flex max-w-full items-center">
          <button
            className={keyClass}
            title="Undo"
            aria-label="Undo"
            disabled={!undo}
            onClick={undo}
          >
            <Undo2 size={20} />
          </button>
          <button
            className={keyClass}
            title="Redo"
            aria-label="Redo"
            disabled={!redo}
            onClick={redo}
          >
            <Redo2 size={20} />
          </button>
          <span className="hidden sm:block h-6 border-l border-current/15 mx-2" />
          {(clipControls === undefined
            ? (["Scroll", "Pen", "Highlight", "Eraser", "Lasso"] as const)
            : (["Scroll", "Pen", "Highlight", "Eraser", "Lasso", "Clip"] as const)).map((t) => (
            <button
              key={t}
              type="button"
              className={
                keyClass +
                " aria-pressed:bg-[var(--highlight-bg)] aria-pressed:ring-1 aria-pressed:ring-inset aria-pressed:ring-[var(--border-soft)]"
              }
              aria-pressed={t === tool}
              aria-label={t}
              disabled={drawing}
              title={t === "Clip" ? "Clip a rectangle into the side note" : t}
              onClick={() => {
                setTool(t);
                setPanel(null);
              }}
            >
              {t === "Lasso" ? <Lasso size={22}/> : t === "Clip" ? <Crop size={21}/> : t === "Scroll" ? (
                <Hand size={22} />
              ) : t === "Eraser" ? (
                <Eraser size={23} />
              ) : (
                <Nib tool={t} colour={selectedInk(styles[t]).colour} />
              )}
            </button>
          ))}
          <button type="button" className={keyClass} disabled={drawing || !cyclePen}
            aria-label="Cycle pen colour" title="Cycle pen colour (hold the pen button to erase)"
            onClick={() => { setPanel(null); cyclePen?.(); }}>
            <Repeat2 size={22} />
          </button>
        </div>
        {tool === "Lasso" ? selectionControls : tool === "Clip" ? clipControls : !brush && tool !== "Eraser" ? (
          <small className="flex h-11 w-[264px] items-center justify-center">
            Drag to move around the page
          </small>
        ) : (
          <div className="flex items-center sm:gap-1">
            <span className="hidden md:block h-6 border-l border-current/15 mr-2" />
            {active.widths.map((width, i) => (
              <button
                key={i}
                disabled={drawing || erasing}
                aria-pressed={!erasing && i === active.width}
                aria-label={["Fine", "Medium", "Bold"][i] + " stroke"}
                title={"Thickness " + width + " · tap again to adjust"}
                className={keyClass + " aria-pressed:bg-current/10"}
                onClick={() => select("width", i)}
              >
                <svg width="36" height="24" viewBox="0 0 36 24" aria-hidden="true">
                  <path d="M9 12h18" stroke="currentColor" strokeLinecap="round"
                    strokeWidth={pen ? width*1.3 : width*0.43} />
                </svg>
              </button>
            ))}
            <span className="hidden sm:block h-6 border-l border-current/15 mx-2" />
            {active.colours.map((c, i) => (
              <button
                key={i}
                disabled={drawing || erasing}
                aria-pressed={!erasing && i === active.colour}
                aria-label={"Colour " + (i + 1)}
                title={c + " · tap again to customise"}
                className={keyClass}
                onClick={() => select("colour", i)}
              >
                <span
                  className="size-7 rounded-full grid place-items-center border border-current/20"
                  style={{
                    backgroundColor: c,
                    outline:
                      i === active.colour ? "2px solid currentColor" : "none",
                    outlineOffset: 3,
                  }}
                >
                  {i === active.colour && (
                    <Check
                      size={16}
                      strokeWidth={3}
                      className="text-white drop-shadow-[0_1px_2px_#000]"
                    />
                  )}
                </span>
              </button>
            ))}
            {erasing ? (
              <button type="button" aria-label="Precision eraser" disabled={drawing}
                aria-pressed={eraserMode === "Precision"}
                title={eraserMode === "Precision" ? "Erasing only where you drag · tap to remove whole strokes" : "Removing whole strokes · tap to erase only where you drag"}
                className={keyClass + " aria-pressed:bg-[var(--highlight-bg)] aria-pressed:text-[var(--highlight)]"}
                onClick={() => setEraserMode(eraserMode === "Precision" ? "Stroke" : "Precision")}>
                <Crosshair size={20} />
              </button>
            ) : <button type="button" aria-label="Ink options" title="Shapes, favourites and input"
              aria-expanded={panel === "options"} disabled={drawing}
              className={keyClass + (pen && shape !== "Freehand" ? " bg-[var(--highlight-bg)] text-[var(--highlight)]" : "")}
              onClick={() => setPanel(panel === "options" ? null : "options")}>
              <Options size={20}/>
            </button>}
          </div>
        )}
      </div>
      {panel && brush && (
        <div
          role="group"
          aria-label="Edit preset"
          data-ink-panel
          className="absolute top-full z-20 left-1/2 -translate-x-1/2 mt-2 w-full max-w-xs rounded-2xl border border-[var(--border-soft)] bg-[var(--panel-strong)] shadow-xl backdrop-blur-xl p-3 grid gap-2 max-h-[45dvh] overflow-auto"
        >
          <div className="flex items-center justify-between text-sm font-semibold">
            {brush} {panel === "options" ? "options" : panel === "width" ? "thickness" : "colour"}
            <button
              className={keyClass}
              aria-label="Close preset"
              onClick={() => setPanel(null)}
            >
              <X size={18} />
            </button>
          </div>
          {panel === "options" ? <>
            {pen && <div className="grid grid-cols-4 gap-1">
              {(Object.keys(modes) as Shape[]).map(name => {
                const Icon = modes[name];
                return <button type="button" key={name} aria-pressed={shape === name}
                  className="grid justify-items-center gap-1 rounded-lg py-2 text-xs aria-pressed:bg-[var(--accent-soft)]"
                  onClick={() => { setShape(name); setPanel(null); }}>
                  <Icon size={20}/>{name}
                </button>;
              })}
            </div>}
            <button type="button" className="flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm bg-[var(--accent-soft)]"
              onClick={() => change({ favourites: favourites.includes(pair)
                ? favourites.filter(n => n !== pair) : [...favourites, pair] })}>
              <Star size={17} fill={favourites.includes(pair) ? "currentColor" : "none"}/>
              {favourites.includes(pair) ? "Remove favourite" : "Save favourite"}
            </button>
            {favourites.length > 0 && <div className="flex flex-wrap">
              {favourites.map((n,i) => {
                const colour = Math.floor(n/3), width = n%3;
                return <button key={n} className={keyClass + " aria-pressed:bg-current/10"} aria-label={"Favourite "+(i+1)}
                  title={"Colour "+(colour+1)+" · "+active.widths[width]} aria-pressed={pair === n}
                  onClick={() => { change({colour,width}); setPanel(null); }}>
                  <svg width="36" height="24" aria-hidden="true">
                    <path d="M9 14 27 10" stroke={active.colours[colour]} strokeLinecap="round"
                      strokeWidth={active.widths[width]*(pen ? 1.3 : .43)}/>
                  </svg>
                </button>;
              })}
            </div>}
            {pen && <div className="border-t border-[var(--border-soft)] pt-1 text-sm">
              {(["pressure","smoothing","penOnly"] as const).map(key =>
                <label key={key} className="flex min-h-10 items-center justify-between">
                  {{pressure:"Pen pressure", smoothing:"Smooth strokes", penOnly:"Ignore finger drawing"}[key]}
                  <input type="checkbox" className="size-5" checked={active[key] ?? key !== "penOnly"}
                    onChange={e => change({[key]:e.target.checked})}/>
                </label>)}
              <small>Use two fingers to pan or pinch to zoom. On PDFs, fingers pan once this device has used an active pen; otherwise a finger or passive stylus writes.</small>
            </div>}
          </> : panel === "width" ? (
            <>
              <svg
                viewBox="0 0 240 58"
                className="rounded-xl w-full bg-white border border-black/10"
                aria-label="Stroke preview"
              >
                <path
                  d="M30 34 Q68 9 119 29 T210 24"
                  fill="none"
                  strokeLinecap="round"
                  strokeWidth={ink.width}
                  stroke={ink.colour}
                  opacity={pen ? 1 : 0.5}
                />
              </svg>
              <div className="flex items-center gap-3">
                <input
                  type="range"
                  className="min-w-0 flex-1 h-11 accent-[var(--highlight)]"
                  aria-label="Stroke thickness"
                  min={pen ? 0.5 : 4}
                  max={pen ? 10 : 48}
                  step={pen ? 0.1 : 1}
                  value={ink.width}
                  onChange={(e) =>
                    change({
                      widths: active.widths.map((v, i) =>
                        i === active.width ? Number(e.target.value) : v,
                      ),
                    })
                  }
                />
                <output className="tabular-nums text-sm">{ink.width}</output>
              </div>
            </>
          ) : (
            <>
              <div className="grid grid-cols-5 justify-items-center">
                {palette.map((c) => (
                  <button
                    key={c}
                    className={keyClass}
                    aria-label={"Choose " + c}
                    onClick={() => {
                      tint(c);
                      setPanel(null);
                    }}
                  >
                    <span
                      className="size-7 rounded-full border border-current/20"
                      style={{ background: c }}
                    />
                  </button>
                ))}
              </div>
              <label className="flex items-center justify-between gap-2 text-sm">
                Custom colour <code>{ink.colour}</code>
                <input
                  aria-label="Custom colour"
                  className="size-11"
                  type="color"
                  value={ink.colour}
                  onChange={(e) => tint(e.target.value)}
                />
              </label>
            </>
          )}
          <button
            className="text-sm font-semibold min-h-11"
            onClick={() => {
              change(
                panel === "width"
                  ? { widths: defaults[brush].widths }
                  : { colours: defaults[brush].colours },
              );
              setPanel(null);
            }}
          >
            Reset {panel === "width" ? "widths" : "colours"}
          </button>
        </div>
      )}
    </div>
  );
}
