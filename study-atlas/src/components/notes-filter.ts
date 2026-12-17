"use client";

import { useStoredOpenIds } from "./use-stored-open-ids";

/** "Handwritten only" is a device preference shared by the Notes index and the folder pane. */
export function useHandwrittenOnly(owner: string): [boolean, (on: boolean) => void] {
  const [ids, save] = useStoredOpenIds("study-atlas:notes-filter:" + owner);
  return [ids.includes("handwritten"), (on) => save(on ? ["handwritten"] : [])];
}
export const isHandwritten = (file: { kind?: string }) => file.kind === "Handwritten";
