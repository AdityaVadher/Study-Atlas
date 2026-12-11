"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import type { AppSettings } from "@/lib/types";

export function SettingsTargetForm({ settings }: { settings: AppSettings }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  function saveTargets(formData: FormData) {
    setError(null);
    setSaved(false);
    const payload = {
      dailyFocusMinutes: Number(formData.get("dailyFocusMinutes")),
      weeklyReviewTarget: Number(formData.get("weeklyReviewTarget")),
      weeklyPomodoroTarget: Number(formData.get("weeklyPomodoroTarget")),
    };

    startTransition(async () => {
      const response = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = (await response.json()) as { error?: string };

      if (!response.ok) {
        setError(body.error ?? "Settings could not be saved.");
        return;
      }

      setSaved(true);
      router.refresh();
    });
  }

  return (
    <form action={saveTargets} className="mt-4 grid gap-3">
      <label className="grid gap-1.5 rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] p-4">
        <span className="text-sm font-semibold">Daily focus target</span>
        <span className="text-xs text-[color:var(--muted)]">Used in Overview readiness and focus progress.</span>
        <input
          name="dailyFocusMinutes"
          type="number"
          min={15}
          max={720}
          step={5}
          defaultValue={settings.dailyFocusMinutes}
          className="mt-2 rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] px-4 py-3 text-sm font-semibold outline-none focus:border-[color:var(--accent)]"
        />
      </label>

      <label className="grid gap-1.5 rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] p-4">
        <span className="text-sm font-semibold">Weekly card review target</span>
        <span className="text-xs text-[color:var(--muted)]">Controls the Weekly Quest target and card progress.</span>
        <input
          name="weeklyReviewTarget"
          type="number"
          min={1}
          max={1000}
          step={1}
          defaultValue={settings.weeklyReviewTarget}
          className="mt-2 rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] px-4 py-3 text-sm font-semibold outline-none focus:border-[color:var(--accent)]"
        />
      </label>

      <label className="grid gap-1.5 rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] p-4">
        <span className="text-sm font-semibold">Weekly Pomodoro target</span>
        <span className="text-xs text-[color:var(--muted)]">Used in the Activity Board focus analytics.</span>
        <input
          name="weeklyPomodoroTarget"
          type="number"
          min={1}
          max={200}
          step={1}
          defaultValue={settings.weeklyPomodoroTarget}
          className="mt-2 rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] px-4 py-3 text-sm font-semibold outline-none focus:border-[color:var(--accent)]"
        />
      </label>

      {error ? <p className="rounded-xl bg-red-500/10 px-4 py-3 text-sm font-semibold text-red-600">{error}</p> : null}
      {saved ? <p className="rounded-xl bg-green-500/10 px-4 py-3 text-sm font-semibold text-green-700">Targets saved. Dashboard metrics updated.</p> : null}

      <button
        type="submit"
        disabled={isPending}
        className="rounded-xl bg-[color:var(--accent)] px-4 py-3 text-sm font-semibold text-white disabled:opacity-60"
      >
        {isPending ? "Saving targets..." : "Save targets"}
      </button>
    </form>
  );
}
