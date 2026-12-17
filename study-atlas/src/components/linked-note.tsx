"use client";
import { ArrowLeftRight, FilePlus2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Reader, type NotePane, type SharedTools } from "./reader";
import { requestReader } from "./reader-controls";
import type { LinkedNote, NoteClip } from "@/lib/note-clips";
import type { NoteBackground } from "@/lib/reader-types";

/** The module's note: a real handwritten note beside the PDF, sharing its toolbar. */
export function LinkedNotePane({
  owner, note, error, side, tools, layout, onBackground, clips, reveal, onPage, onRename, onPages, onSide, onWidth, onClose, onMove, onRemove, onOpenSource,
}: {
  owner: string;
  note?: LinkedNote;
  error: string;
  side: "left" | "right";
  tools: SharedTools;
  layout: NotePane["layout"];
  onBackground: NotePane["onBackground"];
  clips: NoteClip[];
  reveal?: NotePane["reveal"];
  onPage: (page: number) => void;
  onRename: (title: string) => void;
  onPages: (pages: number) => void;
  onSide: (side: "left" | "right") => void;
  onWidth: (percent: number) => void;
  onClose: () => void;
  onMove: NotePane["onMove"];
  onRemove: NotePane["onRemove"];
  onOpenSource: NotePane["onOpenSource"];
}) {
  const router = useRouter();
  const [status, setStatus] = useState("");
  const [start, setStart] = useState(1);
  const [title, setTitle] = useState<string>();
  const resizing = useRef<{ pointer: number; frame: DOMRect } | null>(null);
  async function rename() {
    const next = title?.trim();
    setTitle(undefined);
    if (!note || !next || next === note.title) return;
    try {
      await requestReader({ action: "rename", id: note.id, title: next.slice(0, 180) }, owner);
      onRename(next.slice(0, 180));
      setStatus("");
      router.refresh();
    } catch (failure) {
      setStatus(failure instanceof Error ? failure.message : "Could not rename.");
    }
  }
  async function addPage() {
    if (!note) return;
    try {
      const { pages }: { pages: number } = await requestReader({ action: "add-page", id: note.id }, owner);
      setStart(pages);
      onPages(pages);
      setStatus("Page " + pages + " added");
    } catch (failure) {
      setStatus(failure instanceof Error ? failure.message : "Could not add a page.");
    }
  }
  return (
    <>
      <div className="note-split-handle" role="separator" aria-orientation="vertical" aria-label="Resize note"
        tabIndex={0}
        onKeyDown={(e) => {
          const step = e.key === "ArrowLeft" ? -5 : e.key === "ArrowRight" ? 5 : 0;
          if (!step) return;
          e.preventDefault();
          const current = parseFloat(getComputedStyle(e.currentTarget).getPropertyValue("--note-width")) || 45;
          onWidth(Math.min(80, Math.max(25, current + (side === "right" ? -step : step))));
        }}
        onPointerDown={(e) => {
          const frame = e.currentTarget.closest(".reader-frame")?.getBoundingClientRect();
          if (!frame) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          resizing.current = { pointer: e.pointerId, frame };
        }}
        onPointerMove={(e) => {
          const r = resizing.current;
          if (!r || r.pointer !== e.pointerId) return;
          const left = ((e.clientX - r.frame.left) / r.frame.width) * 100;
          onWidth(Math.round(Math.min(80, Math.max(25, side === "right" ? 100 - left : left))));
        }}
        onPointerUp={() => { resizing.current = null; }}
        onPointerCancel={() => { resizing.current = null; }} />
      <section className="linked-note" aria-label="Note beside this module">
        <header className="linked-note-head">
          {note ? (
            <input aria-label="Note name" value={title ?? note.title} maxLength={180}
              onChange={(e) => setTitle(e.target.value)} onBlur={() => void rename()}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
                if (e.key === "Escape") { setTitle(undefined); e.currentTarget.blur(); }
              }} />
          ) : <span className="subtle">{error ? "" : "Opening note…"}</span>}
          <button type="button" className="tool" aria-label="Add page" title="Add a page" disabled={!note} onClick={() => void addPage()}>
            <FilePlus2 size={16} aria-hidden />
          </button>
          <button type="button" className="tool" aria-label={side === "right" ? "Move note to the left" : "Move note to the right"}
            title="Switch side" onClick={() => onSide(side === "right" ? "left" : "right")}>
            <ArrowLeftRight size={16} aria-hidden />
          </button>
          <button type="button" className="tool" aria-label="Hide note" title="Hide note" onClick={onClose}>
            <X size={16} aria-hidden />
          </button>
        </header>
        {(error || status) && <small className="linked-note-status" role="status">{error || status}</small>}
        {note && (
          <Reader key={note.id + ":" + note.pages} owner={owner} id={note.id} pages={note.pages} start={Math.min(start, note.pages)}
            fullHeight handwritten initialBackground={(note.background ?? "blank") as NoteBackground}
            pane={{ tools, layout, onBackground, clips, reveal, onPage, onMove, onRemove, onOpenSource }} />
        )}
      </section>
    </>
  );
}
