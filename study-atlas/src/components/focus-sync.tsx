"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  advance,
  cancelEnd,
  confirmEnd,
  finish,
  reset,
  TaskRef,
  initialClock,
  remaining,
  type Clock,
} from "@/lib/focus-clock";

const prefix = "study-atlas:focus:v1:";
const activeKey = prefix + "active";
const changed = "study-atlas:clock";
const memory = new Map<string, Clock>();
const unavailable = new Set<string>();
const sending = new Set<string>();
const failures = new Set<string>();

function read(owner: string): Clock {
  if (!unavailable.has(owner)) {
    try {
      const raw = localStorage.getItem(prefix + owner);
      if (!raw) return initialClock;
      const clock = JSON.parse(raw);
      if (Array.isArray(clock.pending) && Number.isFinite(clock.secondsLeft))
        return clock;
    } catch {
      unavailable.add(owner);
    }
  }
  return memory.get(owner) ?? initialClock;
}

function store(owner: string, clock: Clock) {
  memory.set(owner, clock);
  try {
    localStorage.setItem(prefix + owner, JSON.stringify(clock));
    unavailable.delete(owner);
  } catch {
    unavailable.add(owner);
  }
  window.dispatchEvent(new Event(changed));
}

async function flush(owner: string) {
  if (owner === "guest" || sending.has(owner) || !read(owner).pending.length)
    return;
  sending.add(owner);
  window.dispatchEvent(new Event(changed));
  try {
    while (read(owner).pending.length) {
      const session = read(owner).pending[0];
      const response = await fetch("/api/pomodoro-sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...session, owner }),
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok || !(await response.json()).ok) throw new Error();
      const latest = read(owner);
      store(owner, {
        ...latest,
        pending: latest.pending.filter(
          (item) => item.sessionId !== session.sessionId,
        ),
      });
      failures.delete(owner);
      window.dispatchEvent(new Event("study-atlas:focus-saved"));
    }
  } catch {
    failures.add(owner);
  } finally {
    sending.delete(owner);
    window.dispatchEvent(new Event(changed));
  }
}

function tick(owner: string) {
  const clock = read(owner);
  const next = advance(clock, Date.now());
  if (next !== clock) {
    store(owner, owner === "guest" ? { ...next, pending: [] } : next);
    void flush(owner);
  }
}

// Keep the deadline and retry queue alive across client-side route changes.
export function FocusSync() {
  const router = useRouter();
  useEffect(() => {
    function activeOwner() {
      try {
        return sessionStorage.getItem(activeKey);
      } catch {
        return null;
      }
    }
    function check() {
      const owner = activeOwner();
      if (owner) tick(owner);
    }
    function retry() {
      const owner = activeOwner();
      if (owner) {
        tick(owner);
        void flush(owner);
      }
    }
    function refreshProgress() {
      if (
        location.pathname === "/" ||
        location.pathname === "/calendar" ||
        location.pathname === "/analysis"
      )
        router.refresh();
    }
    retry();
    const interval = window.setInterval(check, 1000);
    const retries = window.setInterval(retry, 30000);
    window.addEventListener("online", retry);
    window.addEventListener("pageshow", retry);
    window.addEventListener("study-atlas:focus-saved", refreshProgress);
    document.addEventListener("visibilitychange", retry);
    return () => {
      clearInterval(interval);
      clearInterval(retries);
      window.removeEventListener("online", retry);
      window.removeEventListener("pageshow", retry);
      window.removeEventListener("study-atlas:focus-saved", refreshProgress);
      document.removeEventListener("visibilitychange", retry);
    };
  }, [router]);
  return null;
}

export function selectFocusTask(
  owner: string,
  task: TaskRef,
  intention: string,
) {
  const clock = read(owner);
  if (clock.sessionId || clock.deadline !== null || clock.mode === "break")
    return false;
  store(owner, { ...reset(clock), task, intention });
  return true;
}

export function useFocusClock(owner: string) {
  const [view, setView] = useState({
    clock: initialClock,
    secondsLeft: 1500,
    status: "",
    retry: false,
  });
  useEffect(() => {
    try {
      sessionStorage.setItem(activeKey, owner);
    } catch {
      /* The mounted timer still runs. */
    }
    function render() {
      const clock = read(owner);
      const retry =
        failures.has(owner) && !sending.has(owner) && !!clock.pending.length;
      let status =
        owner === "guest" ? "Sign in to record sessions in Calendar." : "";
      if (clock.pending.length)
        status = retry
          ? "Calendar sync pending. Retrying automatically."
          : "Saving to Calendar…";
      else if (clock.sessionsDone && owner !== "guest")
        status = "Saved to Calendar";
      if (unavailable.has(owner))
        status += " Device storage unavailable. Keep this tab open.";
      setView({
        clock,
        secondsLeft: remaining(clock, Date.now()),
        status,
        retry,
      });
    }
    function update() {
      tick(owner);
      render();
    }
    window.addEventListener(changed, render);
    window.addEventListener("storage", render);
    update();
    void flush(owner);
    const interval = window.setInterval(() => {
      if (read(owner).deadline !== null) update();
    }, 500);
    return () => {
      clearInterval(interval);
      window.removeEventListener(changed, render);
      window.removeEventListener("storage", render);
    };
  }, [owner]);
  function change(patch: Partial<Clock>) {
    store(owner, { ...read(owner), ...patch });
  }
  function toggle() {
    const clock = read(owner);
    if (clock.result || clock.ending) return;
    if (clock.deadline !== null) {
      if (clock.deadline <= Date.now()) return tick(owner);
      change({ secondsLeft: remaining(clock, Date.now()), deadline: null });
    } else {
      change({
        deadline: Date.now() + clock.secondsLeft * 1000,
        sessionId: clock.sessionId || crypto.randomUUID(),
      });
    }
  }
  function requestEnd() {
    const clock = read(owner);
    const next = confirmEnd(clock, Date.now());
    if (next === clock) return;
    if (next.result) return tick(owner);
    store(owner, next);
  }
  function cancel() {
    const clock = read(owner);
    const next = cancelEnd(clock, Date.now());
    if (next !== clock) store(owner, next);
  }
  function end() {
    const clock = read(owner);
    if (!clock.ending) return;
    const next = finish(clock, Date.now());
    store(owner, owner === "guest" ? { ...next, pending: [] } : next);
    void flush(owner);
  }
  return { ...view, change, toggle, requestEnd, cancel, end, sync: () => flush(owner) };
}
