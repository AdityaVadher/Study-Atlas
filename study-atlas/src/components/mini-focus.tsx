"use client";
import { stateLabel } from "@/lib/focus-clock";
import Link from "next/link";
import { Pause, Play, Timer, ChevronDown } from "lucide-react";
import { useEffect, useState } from "react";
import { useFocusClock } from "./focus-sync";

export function MiniFocus({
  home = false,
  inline = false,
  hideIdle = false,
}: { home?: boolean; inline?: boolean; hideIdle?: boolean } = {}) {
  const [owner, setOwner] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/auth/me", { cache: "no-store", signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => setOwner(data?.user?.id ?? ""))
      .catch(() => {});
    return () => controller.abort();
  }, []);
  return owner ? (
    <Controls key={owner} owner={owner} home={home} inline={inline} hideIdle={hideIdle} />
  ) : null;
}
function Controls({
  owner,
  home,
  inline,
  hideIdle,
}: {
  owner: string;
  home: boolean;
  inline: boolean;
  hideIdle: boolean;
}) {
  const { clock, secondsLeft, toggle, retry, sync } = useFocusClock(owner);
  const [compact, setCompact] = useState(
    () => window.matchMedia("(max-width: 1023px)").matches,
  );
  const running = clock.deadline !== null;
  const idle =
    !clock.result &&
    !clock.sessionId &&
    clock.mode === "focus" &&
    !running &&
    !retry &&
    clock.secondsLeft ===
      (clock.mode === "focus" ? clock.focusMinutes : clock.breakMinutes) * 60;
  if (hideIdle && idle) return null;
  const time =
    Math.floor(secondsLeft / 60) +
    ":" +
    String(secondsLeft % 60).padStart(2, "0");
  if (home && !idle) {
    return (
      <Link href="/study/focus">
        <Timer size={22} />
        <span className="min-w-0">
          <small>{stateLabel(clock)}{!clock.result && " · " + time + " remaining"}</small>
          <strong className="truncate">{clock.intention || "Open focus session"}</strong>
        </span>
      </Link>
    );
  }
  if (!idle)
    return (
      <aside
        aria-label="Quick focus"
        className={
          inline
            ? "note-timer active-timer"
            : "fixed bottom-3 right-3 z-30 rounded-xl bg-[var(--panel-strong)] shadow-lg"
        }
      >
        <Link
          href="/study/focus"
          className="flex items-center gap-2 min-h-11 px-3 text-sm tabular-nums"
        >
          <Timer size={16} />
          <span className="truncate max-w-[min(34vw,15rem)]">
            {clock.intention || "Untitled session"}
          </span>
          <span>
            {stateLabel(clock)}
            {!clock.result && " · " + time + " remaining"}
          </span>
        </Link>
      </aside>
    );
  return (
    <aside
      aria-label="Quick focus"
      data-floating={!inline && idle}
      className={
        inline
          ? "note-timer"
          : "fixed z-30 bottom-[calc(.75rem+env(safe-area-inset-bottom))] right-3 flex items-center rounded-full border border-current/10 bg-[var(--panel-strong)] shadow-lg backdrop-blur-xl"
      }
    >
      {compact ? (
        <button
          aria-label="Expand focus timer"
          onClick={() => setCompact(false)}
          className="flex gap-1 items-center justify-center min-w-11 h-11 px-3 tabular-nums"
        >
          <Timer size={17} />
          {running && time}
          {retry && "!"}
        </button>
      ) : (
        <>
          <button
            aria-label={running ? "Pause timer" : "Start timer"}
            className="grid size-11 place-items-center"
            onClick={toggle}
          >
            {running ? <Pause size={17} /> : <Play size={17} />}
          </button>
          <Link
            href="/study/focus"
            className="flex gap-2 items-center h-11 text-sm font-bold tabular-nums"
          >
            {clock.mode === "focus" ? "Focus" : "Break"} {time}
          </Link>
          {retry && (
            <button className="px-2" onClick={sync}>
              Retry
            </button>
          )}
          <button
            aria-label="Collapse focus timer"
            onClick={() => setCompact(true)}
            className="grid size-11 place-items-center"
          >
            <ChevronDown size={17} />
          </button>
        </>
      )}
    </aside>
  );
}
