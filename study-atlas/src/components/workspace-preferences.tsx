"use client";

import { useEffect, useState } from "react";
import { Palette, PenLine } from "lucide-react";
import { loadTools, type Presets } from "@/lib/ink-tools";
import { ThemeToggle } from "./theme-toggle";

export function WorkspacePreferences({ owner }: { owner: string }) {
  const key = "study-atlas:brushes:" + owner;
  const [pen, setPen] = useState<Presets>();
  const [plain, setPlain] = useState(false);
  const [compact, setCompact] = useState(false);
  const [mini, setMini] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      setPen(loadTools(key).Pen);
      setPlain(document.documentElement.dataset.paper === "plain");
      setCompact(document.documentElement.dataset.density === "compact");
      setMini(document.documentElement.dataset.mini !== "hidden");
    });
    return () => cancelAnimationFrame(frame);
  }, [key]);

  function save(name: string, value: string) {
    try {
      localStorage.setItem(name, value);
      setError("");
    } catch {
      setError("Browser storage is unavailable. Changes won’t persist.");
    }
  }

  function density(next: boolean) {
    const value = next ? "compact" : "comfortable";
    document.documentElement.dataset.density = value;
    setCompact(next);
    save("study-atlas-density", value);
  }
  return <>
    <section className="surface">
      <h2><Palette size={18}/>Appearance</h2>
      <div className="preference-row"><span>Theme</span><ThemeToggle choices /></div>
      <div className="preference-row">
        <span>Background</span>
        <div role="group" aria-label="Background" className="setting-choice">
          {["Paper", "Plain"].map(label => (
            <button key={label} disabled={!pen} aria-pressed={plain === (label === "Plain")}
              onClick={() => {
                const value = label.toLowerCase();
                document.documentElement.dataset.paper = value;
                setPlain(value === "plain");
                save("study-atlas-paper", value);
              }}>{label}</button>
          ))}
        </div>
      </div>
      <div className="preference-row">
        <span>Spacing</span>
        <div role="group" aria-label="Spacing" className="setting-choice">
          <button aria-pressed={!compact} disabled={!pen} onClick={() => density(false)}>Comfortable</button>
          <button aria-pressed={compact} disabled={!pen} onClick={() => density(true)}>Compact</button>
        </div>
      </div>
      <label className="preference-row">
        <span>Show idle focus timer</span>
        <input type="checkbox" role="switch" checked={mini} disabled={!pen} onChange={e => {
          const value = e.target.checked ? "visible" : "hidden";
          document.documentElement.dataset.mini = value;
          setMini(e.target.checked);
          save("study-atlas-mini", value);
        }}/>
      </label>
    </section>
    <section className="surface">
      <h2><PenLine size={18}/>Handwriting</h2>
      {(["pressure","smoothing","penOnly"] as const).map(field =>
        <label key={field} className="preference-row">
          <span>{{pressure:"Pen pressure",smoothing:"Smooth strokes",penOnly:"Ignore finger drawing"}[field]}</span>
          <input type="checkbox" role="switch" disabled={!pen} checked={pen?.[field] ?? field !== "penOnly"}
            onChange={e => {
              const tools = loadTools(key);
              const next = {...tools.Pen, [field]: e.target.checked};
              save(key, JSON.stringify({...tools, Pen: next}));
              setPen(next);
            }}/>
        </label>
      )}
    </section>
    {error && <p role="alert">{error}</p>}
  </>;
}
