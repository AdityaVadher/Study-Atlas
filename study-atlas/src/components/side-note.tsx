"use client";

import {
  ArrowLeftRight,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Trash2,
  X,
} from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  emitClipsChanged,
  loadSideNote,
  onClipAdd,
  onClipReveal,
  saveSideNote,
  type ClipBlock,
  type NewClip,
  type SideBlock,
  type TextBlock,
} from "@/lib/side-note";
import "./side-note.css";

type Props = {
  owner: string;
  docId: string;
  side: "left" | "right";
  collapsed: boolean;
  onSide: (s: "left" | "right") => void;
  onCollapse: (c: boolean) => void;
  onClose: () => void;
  onOpenClip: (page: number, rect: [number, number, number, number]) => void;
};

const newText = (text = ""): TextBlock => ({ id: crypto.randomUUID(), kind: "text", text });

function normalize(blocks: SideBlock[]): SideBlock[] {
  if (blocks.length === 0) return [newText()];
  const out = [...blocks];
  if (out[out.length - 1].kind !== "text") out.push(newText());
  return out;
}

function AutoText({
  block,
  placeholder,
  onChange,
}: {
  block: TextBlock;
  placeholder?: string;
  onChange: (text: string) => void;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [block.text]);
  return (
    <textarea
      ref={ref}
      className="side-note-text"
      data-block-id={block.id}
      rows={1}
      value={block.text}
      placeholder={placeholder}
      aria-label="Note text"
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

function insertClip(current: SideBlock[], clip: NewClip, dropY: number | undefined, body: HTMLElement | null) {
  const block: ClipBlock = { ...clip, id: crypto.randomUUID(), kind: "clip" };
  let index = current.length;
  if (dropY !== undefined && body) {
    const els = Array.from(body.querySelectorAll<HTMLElement>("[data-block-id]"));
    for (let i = 0; i < current.length; i++) {
      const el = els.find((n) => n.dataset.blockId === current[i].id);
      if (!el) continue;
      const r = el.getBoundingClientRect();
      if (r.top + r.height / 2 > dropY) {
        index = i;
        break;
      }
    }
  }
  const next = [...current];
  next.splice(index, 0, block);
  if (next[index + 1]?.kind !== "text") next.splice(index + 1, 0, newText());
  return next;
}

export function SideNote({ owner, docId, side, collapsed, onSide, onCollapse, onClose, onOpenClip }: Props) {
  const [blocks, setBlocks] = useState<SideBlock[]>(() => [newText()]);
  const [flashId, setFlashId] = useState<string | null>(null);
  const loaded = useRef(false);
  const blocksRef = useRef(blocks);
  const bodyRef = useRef<HTMLDivElement>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Clips dropped before the stored note finishes loading are applied after it.
  const pending = useRef<{ clip: NewClip; dropY?: number }[]>([]);

  useEffect(() => {
    blocksRef.current = blocks;
  }, [blocks]);

  const emitClips = useCallback(
    (list: SideBlock[]) => {
      emitClipsChanged(
        docId,
        list.filter((b): b is ClipBlock => b.kind === "clip").map((b) => ({ id: b.id, page: b.page, rect: b.rect })),
      );
    },
    [docId],
  );

  const [status, setStatus] = useState("");
  const router = useRouter();
  // The Notes list shows a side note once it has content; refresh it only when that listing changes.
  const listed = useRef<string | null>(null);
  const persist = useCallback(
    (list: SideBlock[]) => {
      setStatus("Saving…");
      const clips = list.filter((b) => b.kind === "clip").length;
      const shape = clips + ":" + list.some((b) => b.kind === "text" && b.text.trim());
      saveSideNote(owner, docId, list).then(
        (paths) => {
          if (paths.size) {
            const next = blocksRef.current.map((b) =>
              b.kind === "clip" && !b.path && paths.has(b.id) ? { ...b, path: paths.get(b.id) } : b);
            blocksRef.current = next;
            setBlocks(next);
          }
          setStatus("Synced");
          if (listed.current !== shape) {
            listed.current = shape;
            router.refresh();
          }
        },
        () => setStatus("Saved on this device"),
      );
    },
    [owner, docId, router],
  );

  useEffect(() => {
    let cancelled = false;
    loaded.current = false;
    loadSideNote(owner, docId).then(({ blocks: stored, unsynced }) => {
      if (cancelled) return;
      let next = normalize(stored);
      const queued = pending.current.splice(0);
      for (const { clip, dropY } of queued) next = insertClip(next, clip, dropY, bodyRef.current);
      setBlocks(next);
      blocksRef.current = next;
      listed.current = stored.filter((b) => b.kind === "clip").length + ":" + stored.some((b) => b.kind === "text" && b.text.trim());
      loaded.current = true;
      emitClips(next);
      if (queued.length || unsynced) persist(next);
    });
    return () => {
      cancelled = true;
      if (saveTimer.current) {
        clearTimeout(saveTimer.current);
        saveTimer.current = null;
        if (loaded.current) persist(blocksRef.current);
      }
    };
  }, [owner, docId, emitClips, persist]);

  const commit = useCallback(
    (next: SideBlock[], now = false) => {
      setBlocks(next);
      blocksRef.current = next;
      emitClips(next);
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = null;
      const save = () => {
        saveTimer.current = null;
        persist(blocksRef.current);
      };
      // Clips save at once; typing is batched.
      if (now) save();
      else saveTimer.current = setTimeout(save, 800);
    },
    [emitClips, persist],
  );
  useEffect(() => {
    const flush = () => {
      if (!saveTimer.current || !loaded.current) return;
      clearTimeout(saveTimer.current);
      saveTimer.current = null;
      persist(blocksRef.current);
    };
    const hidden = () => { if (document.visibilityState === "hidden") flush(); };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", hidden);
    };
  }, [persist]);

  useEffect(
    () =>
      onClipAdd(docId, ({ clip, dropY }) => {
        if (!loaded.current) pending.current.push({ clip, dropY });
        else commit(insertClip(blocksRef.current, clip, dropY, bodyRef.current), true);
      }),
    [docId, commit],
  );

  useEffect(
    () =>
      onClipReveal(docId, ({ id }) => {
        const el = bodyRef.current?.querySelector<HTMLElement>(`[data-block-id="${CSS.escape(id)}"]`);
        el?.scrollIntoView({ block: "center", behavior: "smooth" });
        setFlashId(id);
        setTimeout(() => setFlashId((cur) => (cur === id ? null : cur)), 1200);
      }),
    [docId],
  );

  function setText(id: string, text: string) {
    commit(blocksRef.current.map((b) => (b.id === id && b.kind === "text" ? { ...b, text } : b)));
  }

  function removeClip(id: string) {
    const current = blocksRef.current;
    const i = current.findIndex((b) => b.id === id);
    if (i < 0) return;
    const next = [...current];
    const prev = next[i - 1];
    const after = next[i + 1];
    if (prev?.kind === "text" && after?.kind === "text") {
      next.splice(i - 1, 3, { ...prev, text: `${prev.text}\n${after.text}` });
    } else {
      next.splice(i, 1);
    }
    commit(normalize(next), true);
  }

  if (collapsed) {
    const Open = side === "right" ? PanelRightOpen : PanelLeftOpen;
    return (
      <aside data-side-note aria-label="Side note" className="side-note" data-side={side} data-collapsed={true}>
        <button type="button" className="tool" aria-label="Expand note" title="Expand note" onClick={() => onCollapse(false)}>
          <Open size={18} />
        </button>
      </aside>
    );
  }

  const Close = side === "right" ? PanelRightClose : PanelLeftClose;
  const firstTextId = blocks.length === 1 && blocks[0].kind === "text" && !blocks[0].text ? blocks[0].id : null;

  return (
    <aside data-side-note aria-label="Side note" className="side-note" data-side={side} data-collapsed={false}>
      <div className="side-note-head">
        <span className="side-note-title">Note</span>
        <small className="side-note-status" role="status">{status}</small>
        <button
          type="button"
          className="tool"
          aria-label={side === "right" ? "Move note to the left" : "Move note to the right"}
          title={side === "right" ? "Move note to the left" : "Move note to the right"}
          onClick={() => onSide(side === "right" ? "left" : "right")}
        >
          <ArrowLeftRight size={16} />
        </button>
        <button type="button" className="tool" aria-label="Collapse note" title="Collapse note" onClick={() => onCollapse(true)}>
          <Close size={16} />
        </button>
        <button type="button" className="tool" aria-label="Close note" title="Close note" onClick={onClose}>
          <X size={16} />
        </button>
      </div>
      <div className="side-note-body" ref={bodyRef}>
        {blocks.map((b) =>
          b.kind === "text" ? (
            <AutoText
              key={b.id}
              block={b}
              placeholder={b.id === firstTextId ? "Write here…" : undefined}
              onChange={(t) => setText(b.id, t)}
            />
          ) : (
            <figure
              key={b.id}
              className="side-note-clip"
              data-block-id={b.id}
              data-flash={flashId === b.id}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img draggable={false} src={b.src} alt={`Clip from page ${b.page}`} width={b.width} height={b.height} onClick={() => onOpenClip(b.page, b.rect)} />
              <figcaption>
                <button type="button" className="side-note-page" onClick={() => onOpenClip(b.page, b.rect)}>
                  Page {b.page} ↗
                </button>
              </figcaption>
              <button type="button" className="side-note-remove" aria-label="Remove clip" title="Remove clip" onClick={() => removeClip(b.id)}>
                <Trash2 size={14} />
              </button>
            </figure>
          ),
        )}
      </div>
    </aside>
  );
}
