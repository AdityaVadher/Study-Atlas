"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { requestReader } from "./reader-controls";
import { Bookmark } from "lucide-react";

export function readingKey(owner: string, id: string) {
  return "study-atlas:reading:" + owner + ":" + id;
}
const pendingPositions = new Map<string, Promise<unknown>>();
export function rememberNote(owner: string, id: string, type: "reader" | "guide" | "file", page: number) {
  const previous = pendingPositions.get(owner) ?? Promise.resolve();
  const next = previous.then(() => requestReader({ action: "position", id, type, page }, owner))
    .catch(() => undefined);
  pendingPositions.set(owner, next);
  void next.then(() => {
    if (pendingPositions.get(owner) === next) pendingPositions.delete(owner);
  });
}

function marks(key: string, pages: number): number[] {
  const list: unknown = JSON.parse(
    localStorage.getItem(key + ":marks") ?? "[]",
  );
  return Array.isArray(list)
    ? list.filter((n) => Number.isInteger(n) && n > 0 && n <= pages)
    : [];
}
type Props = { owner: string; id: string; pages: number };
export function ResumeNote({ owner, id, pages }: Props) {
  const key = readingKey(owner, id);
  const [page, setPage] = useState(0);
  useEffect(() => {
    const read = () => {
      try {
        setPage(Number(localStorage.getItem(key)));
      } catch {
        /* Optional device history. */
      }
    };
    read();
    window.addEventListener("pageshow", read);
    return () => window.removeEventListener("pageshow", read);
  }, [key]);
  return Number.isInteger(page) && page > 1 && page <= pages ? (
    <Link
      className="tool justify-self-start"
      href={"/study/notes/" + id + "?page=" + page}
    >
      Resume page {page}
    </Link>
  ) : null;
}

export function PageMarks({
  owner,
  id,
  pages,
  page,
  setPage,
  locked,
  trackNote,
}: Props & { page: number; setPage: (n: number) => void; locked: boolean; trackNote: boolean }) {
  const key = readingKey(owner, id);
  const [list, setList] = useState<number[]>([]);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const sync = (event?: StorageEvent) => {
      if (event && event.key !== key + ":marks" && event.key !== null) return;
      try {
        if (!event) localStorage.setItem(key, String(page));
        setList(marks(key, pages));
      } catch {
        setFailed(true);
      }
    };
    sync();
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [key, page, pages]);
  useEffect(() => {
    if (trackNote) rememberNote(owner, id, "reader", page);
  }, [owner, id, page, trackNote]);
  const marked = list.includes(page);
  function toggle() {
    try {
      const current = marks(key, pages);
      const next = marked
        ? current.filter((n) => n !== page)
        : [...new Set([...current, page])].sort((a, b) => a - b);
      localStorage.setItem(key + ":marks", JSON.stringify(next));
      setList(next);
    } catch {
      setFailed(true);
    }
  }
  if (failed) return <small>Device bookmarks unavailable</small>;
  return (
    <>
      <span hidden id={"bookmark-scope-" + id}>Saved only on this device</span>
      <button
        className="tool"
        title={marked ? "Remove bookmark from this device" : "Bookmark on this device"}
        aria-describedby={"bookmark-scope-" + id}
        aria-label="Bookmark page"
        aria-pressed={marked}
        onClick={toggle}
      >
        <Bookmark size={17} fill={marked ? "currentColor" : "none"} />
      </button>
      {list.length > 0 && (
        <select
          aria-label="Bookmarks"
          title="Bookmarks on this device"
          aria-describedby={"bookmark-scope-" + id}
          className="tool"
          disabled={locked}
          value=""
          onChange={(e) => setPage(Number(e.target.value))}
        >
          <option value="" disabled>
            Bookmarks ({list.length})
          </option>
          {list.map((n) => (
            <option key={n} value={n}>
              Page {n}
            </option>
          ))}
        </select>
      )}
    </>
  );
}
