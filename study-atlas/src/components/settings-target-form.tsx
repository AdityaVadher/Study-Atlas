"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import type { AppSettings } from "@/lib/types";

export function SettingsTargetForm({
  settings,
  owner,
}: {
  settings: AppSettings;
  owner: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  function saveTargets(formData: FormData) {
    setError(null);
    setSaved(false);
    const payload = {
      weeklyFocusHours: Number(formData.get("weeklyFocusHours")),
      monthlyFocusHours: Number(formData.get("monthlyFocusHours")),
      dailyFocusMinutes: Number(formData.get("dailyFocusMinutes")),
      weeklyReviewTarget: Number(formData.get("weeklyReviewTarget")),
      weeklyPomodoroTarget: Number(formData.get("weeklyPomodoroTarget")),
    };

    startTransition(async () => {
      try {
        const response = await fetch("/api/settings", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Study-Owner": owner,
          },
          body: JSON.stringify(payload),
        });
        const body = (await response.json()) as { error?: string };

        if (!response.ok) {
          setError(body.error ?? "Settings could not be saved.");
          return;
        }

        setSaved(true);
        router.refresh();
      } catch {
        setError(
          "Could not save targets. Check your connection and try again.",
        );
      }
    });
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        saveTargets(new FormData(event.currentTarget));
      }}
      className="mt-4 grid gap-3"
    >
      <label className="grid gap-1.5 rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] p-4">
        <span className="text-sm font-semibold">Daily focus target</span>
        <span className="text-xs text-[color:var(--muted)]">
          Minutes of focused study per day.
        </span>
        <input
          name="dailyFocusMinutes"
          type="number"
          min={15}
          max={720}
          step={1}
          defaultValue={settings.dailyFocusMinutes}
          className="mt-2 rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] px-4 py-3 text-sm font-semibold outline-none focus:border-[color:var(--accent)]"
        />
      </label>

      {(["weeklyFocusHours", "monthlyFocusHours"] as const).map((key) => (
        <label
          key={key}
          className="grid gap-1.5 rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] p-4"
        >
          <span className="text-sm font-semibold">
            {key === "weeklyFocusHours" ? "Weekly" : "Monthly"} focus hours
          </span>
          <span className="text-xs text-[color:var(--muted)]">
            Leave blank to use your daily goal.
          </span>
          <input
            name={key}
            type="number"
            min={0.5}
            max={key === "weeklyFocusHours" ? 168 : 744}
            step={0.5}
            defaultValue={settings[key] || ""}
            placeholder="Automatic"
            className="mt-2 min-w-0 rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] px-4 py-3 text-sm font-semibold"
          />
        </label>
      ))}

      <label className="grid gap-1.5 rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] p-4">
        <span className="text-sm font-semibold">Weekly card review target</span>
        <span className="text-xs text-[color:var(--muted)]">
          Card reviews per week in Calendar.
        </span>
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
        <span className="text-xs text-[color:var(--muted)]">
          Focus sessions to complete each week.
        </span>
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

      {error ? (
        <p className="rounded-xl bg-red-500/10 px-4 py-3 text-sm font-semibold text-red-600">
          {error}
        </p>
      ) : null}
      {saved ? (
        <p className="rounded-xl bg-green-500/10 px-4 py-3 text-sm font-semibold text-green-700">
          Targets saved. Dashboard metrics updated.
        </p>
      ) : null}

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
