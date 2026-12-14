import "server-only";

import { createSupabaseAdminClient } from "@/lib/supabase";

type SupabaseAnalysisRow = {
  id: string;
  material_id: string;
  kind: string;
  title: string;
  payload: unknown;
  created_at: string;
  updated_at: string;
};

function getStudyArtifactsClient() {
  const supabase = createSupabaseAdminClient();

  if (!supabase) {
    throw new Error("Supabase admin client is not configured.");
  }

  return supabase;
}

async function assertSupabaseMaterialOwnership(
  supabase: ReturnType<typeof getStudyArtifactsClient>,
  userId: string,
  materialId: string,
) {
  const { data, error } = await supabase
    .from("materials")
    .select("id")
    .eq("id", materialId)
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  if (!data) {
    throw new Error("Choose a material from your own workspace.");
  }
}

export async function upsertSupabaseAnalysis(input: {
  materialId: string;
  userId: string;
  kind: string;
  title: string;
  payload: unknown;
}) {
  const supabase = getStudyArtifactsClient();
  await assertSupabaseMaterialOwnership(supabase, input.userId, input.materialId);

  const now = new Date().toISOString();
  const { error } = await supabase.from("analyses").upsert(
    {
      id: crypto.randomUUID(),
      material_id: input.materialId,
      kind: input.kind,
      title: input.title,
      payload: input.payload,
      created_at: now,
      updated_at: now,
    },
    { onConflict: "material_id,kind" },
  );

  if (error) {
    throw new Error(error.message);
  }
}

export async function listSupabaseAnalysesByKindForUser<T>(kind: string, userId: string) {
  const supabase = getStudyArtifactsClient();
  const { data, error } = await supabase
    .from("analyses")
    .select("id,material_id,kind,title,payload,created_at,updated_at,materials!inner(user_id)")
    .eq("kind", kind)
    .eq("materials.user_id", userId)
    .order("updated_at", { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  return ((data ?? []) as SupabaseAnalysisRow[]).map((row) => ({
    materialId: row.material_id,
    title: row.title,
    payload: row.payload as T,
    updatedAt: row.updated_at,
  }));
}

export async function deleteSupabaseAnalysesForMaterial(materialId: string, kinds: string[], userId: string) {
  if (kinds.length === 0) {
    return 0;
  }

  const supabase = getStudyArtifactsClient();
  const { data: material, error: materialError } = await supabase
    .from("materials")
    .select("id")
    .eq("id", materialId)
    .eq("user_id", userId)
    .maybeSingle();

  if (materialError) {
    throw new Error(materialError.message);
  }

  if (!material) {
    return 0;
  }

  const { error, count } = await supabase
    .from("analyses")
    .delete({ count: "exact" })
    .eq("material_id", materialId)
    .in("kind", kinds);

  if (error) {
    throw new Error(error.message);
  }

  return count ?? 0;
}
