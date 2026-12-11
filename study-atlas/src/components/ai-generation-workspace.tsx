"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Brain, FileText, Loader2, Sparkles, WandSparkles } from "lucide-react";

import type { LlmProvider, LlmProviderStatus, MaterialRecord } from "@/lib/types";

type GenerationMode = "notes" | "flashcards";

export function AiGenerationWorkspace({
  materials,
  providers,
  defaultProvider,
  mode,
}: {
  materials: MaterialRecord[];
  providers: LlmProviderStatus[];
  defaultProvider: LlmProvider | null;
  mode: GenerationMode;
}) {
  const router = useRouter();
  const connectedProviders = providers.filter((provider) => provider.connected);
  const [provider, setProvider] = useState<LlmProvider | "auto">(defaultProvider ?? "auto");
  const [materialId, setMaterialId] = useState(materials[0]?.id ?? "");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const selectedMaterial = useMemo(
    () => materials.find((material) => material.id === materialId) ?? null,
    [materialId, materials],
  );
  const isNotes = mode === "notes";

  function generate() {
    if (!materialId) {
      setError("Choose a source PDF or book first.");
      return;
    }

    setError(null);
    setSuccess(null);
    startTransition(() => {
      void fetch(`/api/materials/${materialId}/${isNotes ? "generate-notes" : "generate-cards"}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider: provider === "auto" ? null : provider }),
      })
        .then(async (response) => {
          const payload = (await response.json().catch(() => null)) as { count?: number; error?: string } | null;
          if (!response.ok) {
            throw new Error(payload?.error ?? "Generation failed.");
          }
          setSuccess(
            isNotes
              ? `Generated ${payload?.count ?? 0} note sections.`
              : `Generated ${payload?.count ?? 0} flashcards.`,
          );
          router.refresh();
        })
        .catch((generateError: unknown) => {
          setError(generateError instanceof Error ? generateError.message : "Generation failed.");
        });
    });
  }

  return (
    <section className="grid gap-5 xl:grid-cols-[0.9fr_1.1fr]">
      <div className="rounded-[1.65rem] bg-black p-6 text-white">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-black uppercase tracking-[0.22em] text-white/45">Generation console</p>
            <h2 className="mt-2 text-4xl font-black tracking-[-0.08em]">
              {isNotes ? "Build AI notes" : "Build AI flashcards"}
            </h2>
          </div>
          {isNotes ? <FileText className="h-8 w-8 text-[#18c97b]" /> : <Brain className="h-8 w-8 text-[#eef04c]" />}
        </div>

        <div className="mt-7 grid gap-4">
          <label className="grid gap-2">
            <span className="text-xs font-black uppercase tracking-[0.18em] text-white/45">Source material</span>
            <select
              value={materialId}
              onChange={(event) => setMaterialId(event.target.value)}
              className="h-14 rounded-2xl border border-white/12 bg-white/10 px-4 text-sm font-black text-white outline-none"
            >
              {materials.length === 0 ? <option value="">No source material yet</option> : null}
              {materials.map((material) => (
                <option key={material.id} value={material.id} className="text-black">
                  {material.title}
                </option>
              ))}
            </select>
          </label>

          <div className="grid gap-2">
            <span className="text-xs font-black uppercase tracking-[0.18em] text-white/45">AI engine</span>
            <div className="grid gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setProvider("auto")}
                className={`rounded-2xl border px-4 py-3 text-left text-sm font-black transition duration-100 ${
                  provider === "auto" ? "border-white bg-white text-black" : "border-white/12 bg-white/10 text-white hover:bg-white/15"
                }`}
              >
                Auto fallback
                <span className="mt-1 block text-xs font-bold opacity-60">Use the first available provider.</span>
              </button>
              {providers.map((item) => (
                <button
                  key={item.provider}
                  type="button"
                  disabled={!item.connected}
                  onClick={() => setProvider(item.provider)}
                  className={`rounded-2xl border px-4 py-3 text-left text-sm font-black transition duration-100 disabled:cursor-not-allowed disabled:opacity-35 ${
                    provider === item.provider ? "border-white bg-white text-black" : "border-white/12 bg-white/10 text-white hover:bg-white/15"
                  }`}
                >
                  {item.label}
                  <span className="mt-1 block text-xs font-bold opacity-60">{item.connected ? item.model : "API key missing"}</span>
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            disabled={isPending || !materialId || connectedProviders.length === 0}
            onClick={generate}
            className="no-control-motion inline-flex h-14 items-center justify-center gap-2 rounded-full bg-white px-6 text-sm font-black text-black transition duration-100 hover:bg-[#dff6f2] disabled:cursor-not-allowed disabled:opacity-45"
          >
            {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <WandSparkles className="h-4 w-4" />}
            {isPending ? "Generating..." : isNotes ? "Generate notes" : "Generate flashcards"}
          </button>
        </div>

        {error ? <p className="mt-4 rounded-2xl bg-rose-500/15 p-3 text-sm font-bold text-rose-100">{error}</p> : null}
        {success ? <p className="mt-4 rounded-2xl bg-[#18c97b]/20 p-3 text-sm font-bold text-[#c9f7df]">{success}</p> : null}
      </div>

      <div className="rounded-[1.65rem] border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] p-6">
        <p className="text-xs font-black uppercase tracking-[0.22em] text-[color:var(--muted)]">Preview</p>
        <h3 className="mt-2 text-3xl font-black tracking-[-0.08em]">{selectedMaterial?.title ?? "Choose material"}</h3>
        <p className="mt-3 text-sm font-bold leading-6 text-[color:var(--muted)]">
          {selectedMaterial?.preview || "Upload a book or PDF in Study > Files, then come back here to generate content."}
        </p>
        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          {[
            ["Subject", selectedMaterial?.subject ?? "Unfiled"],
            ["Type", selectedMaterial?.category ?? "-"],
            ["Words", selectedMaterial ? selectedMaterial.wordCount.toLocaleString() : "0"],
          ].map(([label, value]) => (
            <div key={label} className="rounded-[1rem] bg-black/5 p-4 dark:bg-white/10">
              <p className="text-xs font-black text-[color:var(--muted)]">{label}</p>
              <p className="mt-2 text-lg font-black">{value}</p>
            </div>
          ))}
        </div>
        <div className="mt-6 rounded-[1.2rem] bg-[#dff6f2] p-5 text-black">
          <Sparkles className="h-5 w-5" />
          <p className="mt-3 text-sm font-black leading-6">
            {isNotes
              ? "AI notes will be rebuilt from the selected source and then appear in Study > Notes."
              : "AI flashcards will replace the generated card set for this source and then appear in Study > Flashcards."}
          </p>
        </div>
      </div>
    </section>
  );
}
