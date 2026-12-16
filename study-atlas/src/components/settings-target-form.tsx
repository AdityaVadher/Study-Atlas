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

  const targets = [
    ["dailyFocusMinutes", "Daily focus", "min", 15, 720, 1],
    ["weeklyFocusHours", "Weekly focus", "hours", .5, 168, .5],
    ["monthlyFocusHours", "Monthly focus", "hours", .5, 744, .5],
    ["weeklyReviewTarget", "Weekly reviews", "cards", 1, 1000, 1],
    ["weeklyPomodoroTarget", "Weekly sessions", "sessions", 1, 200, 1],
  ] as const;
  return (
    <form onSubmit={event => {
      event.preventDefault();
      saveTargets(new FormData(event.currentTarget));
    }} onChange={() => { setSaved(false); setError(null); }}>
      {targets.map(([key,label,unit,min,max,step]) => (
        <label key={key} className="preference-row">
          <span>{label}</span>
          <span className="target-value">
            <input type="number" name={key} min={min} max={max} step={step}
              required={step === 1} placeholder={step === .5 ? "Auto" : undefined}
              defaultValue={settings[key] || ""} disabled={isPending} />
            {unit}
          </span>
        </label>
      ))}
      <small>Leave focus hours blank to use your daily target.</small>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button className="action" disabled={isPending}>{isPending ? "Saving…" : "Save targets"}</button>
        {error && <p role="alert">{error}</p>}
        {saved && <p role="status" className="text-sm text-[var(--highlight)]">Targets saved</p>}
      </div>
    </form>
  );
}
