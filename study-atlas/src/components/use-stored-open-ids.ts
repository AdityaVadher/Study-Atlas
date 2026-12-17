"use client";

import { useSyncExternalStore } from "react";

const listeners = new Set<() => void>();
const memory = new Map<string, string>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}
function read(key: string) {
  try {
    return window.localStorage.getItem(key) ?? memory.get(key) ?? "";
  } catch {
    return memory.get(key) ?? "";
  }
}
function parse(raw: string) {
  try {
    const saved = JSON.parse(raw || "[]");
    return Array.isArray(saved) ? saved.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

/** Expanded-section ids remembered on this device under a localStorage key. Empty on the server and first paint. */
export function useStoredOpenIds(key: string): [string[], (next: string[]) => void] {
  const raw = useSyncExternalStore(subscribe, () => read(key), () => "");
  const save = (next: string[]) => {
    const value = JSON.stringify(next);
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // Blocked storage: the sections still work for this visit.
    }
    memory.set(key, value);
    listeners.forEach(listener => listener());
  };
  return [parse(raw), save];
}
