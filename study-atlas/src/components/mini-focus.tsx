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
    () => !inline || window.matchMedia("(max-width: 1023px)").matches,
  );
  const running = clock.deadline !== null;
  const active = running || !!clock.sessionId || clock.mode === "break";
  const idle = !active && !clock.result && !clock.pending.length;
  if (hideIdle && idle) return null;
  const time =
    Math.floor(secondsLeft / 60) +
    ":" +
    String(secondsLeft % 60).padStart(2, "0");
  const label = retry ? "Sync pending" : stateLabel(clock);
  const title = clock.intention || (clock.result ? "View session" : "Open focus");
  if (home && !idle) {
    return (
      <Link href="/study/focus">
        <Timer size={22} />
        <span className="min-w-0">
          <small>{label}{active && " · " + time + " remaining"}</small>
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
            : "folio-mini-float fixed bottom-[calc(.75rem+env(safe-area-inset-bottom))] right-3 z-30 flex max-w-[calc(100vw-1.5rem)] items-center rounded-full border border-[var(--border-soft)] bg-[var(--panel-strong)] shadow-lg"
        }
      >
        <Link
          href="/study/focus"
          title={title}
          className="flex min-w-0 items-center gap-2 min-h-11 rounded-full px-3 text-sm tabular-nums"
        >
          {inline || !active || retry || clock.ending ? (
            <>
              <Timer size={16} className="shrink-0" />
              <span className="min-w-0">
                <strong className="block truncate max-w-[min(50vw,14rem)]">{title}</strong>
                <span className="block text-xs">{label}{active && " · " + time + " remaining"}</span>
              </span>
            </>
          ) : (
            <span className="whitespace-nowrap font-semibold">
              <span className="sr-only">{title} · {label} · </span>
              {clock.mode === "break" && "Break "}{time}
              <span className="sr-only"> remaining</span>
            </span>
          )}
        </Link>
        {active && !clock.ending && (
          <button
            aria-label={running ? "Pause timer" : "Resume timer"}
            className="grid size-11 shrink-0 place-items-center rounded-full"
            onClick={toggle}
          >
            {running ? <Pause size={17} /> : <Play size={17} />}
          </button>
        )}
        {retry && (
          <button className="min-h-11 px-2 text-sm" onClick={sync}>Retry</button>
        )}
      </aside>
    );
  return (
    <aside
      aria-label="Quick focus"
      data-floating={!inline && idle}
      className={
        inline
          ? "note-timer"
          : "folio-mini-float fixed z-30 bottom-[calc(.75rem+env(safe-area-inset-bottom))] right-3 flex items-center rounded-full border border-current/10 bg-[var(--panel-strong)] shadow-lg backdrop-blur-xl"
      }
    >
      {compact ? (
        <button
          aria-label="Expand focus timer"
          onClick={() => setCompact(false)}
          className="flex gap-1 items-center justify-center min-w-11 h-11 rounded-full px-3 tabular-nums"
        >
          <Timer size={17} />
        </button>
      ) : (
        <>
          <button
            aria-label="Start timer"
            className="grid size-11 place-items-center"
            onClick={toggle}
          >
            <Play size={17} />
          </button>
          <Link
            href="/study/focus"
            className="flex gap-2 items-center h-11 text-sm font-bold tabular-nums"
          >
            Focus {time}
          </Link>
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
