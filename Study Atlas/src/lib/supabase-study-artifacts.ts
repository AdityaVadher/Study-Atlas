import "server-only";

import { createSupabaseAdminClient } from "@/lib/supabase";
import { insertSupabaseMaterial } from "@/lib/supabase-materials";
import type { CardOrigin, CardRank, FlashcardDraft, MaterialRecord, StudyCardRecord } from "@/lib/types";

type SupabaseAnalysisRow = {
  id: string;
  material_id: string;
  kind: string;
  title: string;
  payload: unknown;
  created_at: string;
  updated_at: string;
};

type SupabaseCardRow = {
  id: string;
  material_id: string;
  material_title: string;
  topic: string;
  prompt: string;
  answer: string;
  source_excerpt: string | null;
  origin: CardOrigin;
  rank: CardRank;
  due_at: string;
  interval_days: number;
  ease: number;
  repetitions: number;
  last_reviewed_at: string | null;
  created_at: string;
};

type ReviewDay = {
  date: string;
  reviews: number;
  averageRating: number;
};

const cardSelect = `
  id,
  material_id,
  topic,
  prompt,
  answer,
  source_excerpt,
  origin,
  rank,
  due_at,
  interval_days,
  ease,
  repetitions,
  last_reviewed_at,
  created_at,
  materials!inner(title,user_id)
`;

function getStudyArtifactsClient() {
  const supabase = createSupabaseAdminClient();

  if (!supabase) {
    throw new Error("Supabase admin client is not configured.");
  }

  return supabase;
}

function materialFrom(row: Record<string, unknown>) {
  const material = row.materials as { title?: string | null; user_id?: string | null } | { title?: string | null; user_id?: string | null }[] | null;
  return Array.isArray(material) ? material[0] : material;
}

function normalizeCardRow(row: Record<string, unknown>): SupabaseCardRow {
  return {
    id: String(row.id),
    material_id: String(row.material_id),
    material_title: materialFrom(row)?.title ?? "Untitled material",
    topic: String(row.topic ?? ""),
    prompt: String(row.prompt ?? ""),
    answer: String(row.answer ?? ""),
    source_excerpt: typeof row.source_excerpt === "string" ? row.source_excerpt : null,
    origin: (row.origin ?? "human") as CardOrigin,
    rank: (row.rank ?? "N") as CardRank,
    due_at: String(row.due_at),
    interval_days: Number(row.interval_days ?? 0),
    ease: Number(row.ease ?? 2.5),
    repetitions: Number(row.repetitions ?? 0),
    last_reviewed_at: typeof row.last_reviewed_at === "string" ? row.last_reviewed_at : null,
    created_at: String(row.created_at),
  };
}

function toStudyCardRecord(row: SupabaseCardRow): StudyCardRecord {
  return {
    id: row.id,
    materialId: row.material_id,
    materialTitle: row.material_title,
    topic: row.topic,
    prompt: row.prompt,
    answer: row.answer,
    sourceExcerpt: row.source_excerpt ?? "",
    origin: row.origin,
    rank: row.rank,
    dueAt: row.due_at,
    intervalDays: row.interval_days,
    ease: row.ease,
    repetitions: row.repetitions,
    lastReviewedAt: row.last_reviewed_at,
    createdAt: row.created_at,
  };
}

function toCardInsert(input: FlashcardDraft & { id?: string; materialId: string; origin?: CardOrigin; createdAt?: string }) {
  const createdAt = input.createdAt ?? new Date().toISOString();
  return {
    id: input.id ?? crypto.randomUUID(),
    material_id: input.materialId,
    topic: input.topic,
    prompt: input.prompt,
    answer: input.answer,
    source_excerpt: input.sourceExcerpt,
    origin: input.origin ?? "human",
    rank: input.rank ?? "N",
    due_at: createdAt,
    interval_days: 0,
    ease: 2.5,
    repetitions: 0,
    last_reviewed_at: null,
    created_at: createdAt,
  };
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

async function assertSupabaseMaterialsOwnership(
  supabase: ReturnType<typeof getStudyArtifactsClient>,
  userId: string,
  materialIds: string[],
) {
  const uniqueIds = Array.from(new Set(materialIds.map((id) => id.trim()).filter(Boolean)));

  if (uniqueIds.length === 0) {
    return;
  }

  const { data, error } = await supabase
    .from("materials")
    .select("id")
    .eq("user_id", userId)
    .in("id", uniqueIds);

  if (error) {
    throw new Error(error.message);
  }

  const ownedIds = new Set((data ?? []).map((row) => String(row.id)));
  const hasForeignMaterial = uniqueIds.some((id) => !ownedIds.has(id));

  if (hasForeignMaterial) {
    throw new Error("Choose materials from your own workspace.");
  }
}

async function assertSupabaseCardOwnership(
  supabase: ReturnType<typeof getStudyArtifactsClient>,
  userId: string,
  cardId: string,
) {
  const { data, error } = await supabase
    .from("cards")
    .select("id,materials!inner(user_id)")
    .eq("id", cardId)
    .eq("materials.user_id", userId)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  if (!data) {
    throw new Error("I couldn't find that flashcard anymore.");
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

export async function replaceSupabaseCardsForMaterial(
  materialId: string,
  userId: string,
  cards: FlashcardDraft[],
  origin: CardOrigin = "ai",
) {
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
    throw new Error("Choose a material from your own workspace.");
  }

  const { error: deleteError } = await supabase.from("cards").delete().eq("material_id", materialId);

  if (deleteError) {
    throw new Error(deleteError.message);
  }

  if (cards.length === 0) {
    return;
  }

  const createdAt = new Date().toISOString();
  const { error } = await supabase
    .from("cards")
    .insert(cards.map((card) => toCardInsert({ ...card, materialId, origin, createdAt })));

  if (error) {
    throw new Error(error.message);
  }
}

export async function listSupabaseAllCards(userId: string): Promise<StudyCardRecord[]> {
  const supabase = getStudyArtifactsClient();
  const { data, error } = await supabase
    .from("cards")
    .select(cardSelect)
    .eq("materials.user_id", userId)
    .order("due_at", { ascending: true })
    .order("created_at", { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  return ((data ?? []) as Record<string, unknown>[]).map(normalizeCardRow).map(toStudyCardRecord);
}

export async function listSupabaseDueCards(userId: string, limit = 8): Promise<StudyCardRecord[]> {
  const supabase = getStudyArtifactsClient();
  const { data, error } = await supabase
    .from("cards")
    .select(cardSelect)
    .eq("materials.user_id", userId)
    .lte("due_at", new Date().toISOString())
    .order("due_at", { ascending: true })
    .order("created_at", { ascending: true })
    .limit(limit);

  if (error) {
    throw new Error(error.message);
  }

  return ((data ?? []) as Record<string, unknown>[]).map(normalizeCardRow).map(toStudyCardRecord);
}

export async function countSupabaseCards(userId: string) {
  const supabase = getStudyArtifactsClient();
  const { count, error } = await supabase
    .from("cards")
    .select("id,materials!inner(user_id)", { count: "exact", head: true })
    .eq("materials.user_id", userId);

  if (error) {
    throw new Error(error.message);
  }

  return count ?? 0;
}

export async function countSupabaseDueCards(userId: string) {
  const supabase = getStudyArtifactsClient();
  const { count, error } = await supabase
    .from("cards")
    .select("id,materials!inner(user_id)", { count: "exact", head: true })
    .eq("materials.user_id", userId)
    .lte("due_at", new Date().toISOString());

  if (error) {
    throw new Error(error.message);
  }

  return count ?? 0;
}

export async function getSupabaseCardById(id: string, userId: string): Promise<StudyCardRecord | null> {
  const supabase = getStudyArtifactsClient();
  const { data, error } = await supabase
    .from("cards")
    .select(cardSelect)
    .eq("id", id)
    .eq("materials.user_id", userId)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  return data ? toStudyCardRecord(normalizeCardRow(data as Record<string, unknown>)) : null;
}

export async function insertSupabaseManualCard(userId: string, input: FlashcardDraft & { materialId: string }) {
  const supabase = getStudyArtifactsClient();
  await assertSupabaseMaterialOwnership(supabase, userId, input.materialId);

  const { data, error } = await supabase
    .from("cards")
    .insert(toCardInsert({ ...input, origin: "human" }))
    .select(cardSelect)
    .eq("materials.user_id", userId)
    .single();

  if (error) {
    throw new Error(error.message);
  }

  return toStudyCardRecord(normalizeCardRow(data as Record<string, unknown>));
}

export async function insertSupabaseCards(userId: string, cards: Array<FlashcardDraft & { materialId: string }>) {
  if (cards.length === 0) {
    return 0;
  }

  const supabase = getStudyArtifactsClient();
  await assertSupabaseMaterialsOwnership(supabase, userId, cards.map((card) => card.materialId));

  const createdAt = new Date().toISOString();
  const { error } = await supabase
    .from("cards")
    .insert(cards.map((card) => toCardInsert({ ...card, origin: "human", createdAt })));

  if (error) {
    throw new Error(error.message);
  }

  return cards.length;
}

export async function updateSupabaseCard(input: FlashcardDraft & { id: string; materialId: string }, userId: string) {
  const supabase = getStudyArtifactsClient();
  const existing = await getSupabaseCardById(input.id, userId);

  if (!existing) {
    throw new Error("I couldn't find that flashcard anymore.");
  }

  const { data: targetMaterial, error: materialError } = await supabase
    .from("materials")
    .select("id")
    .eq("id", input.materialId)
    .eq("user_id", userId)
    .maybeSingle();

  if (materialError) {
    throw new Error(materialError.message);
  }

  if (!targetMaterial) {
    throw new Error("Choose a material from your own workspace.");
  }

  const { error } = await supabase
    .from("cards")
    .update({
      material_id: input.materialId,
      topic: input.topic,
      prompt: input.prompt,
      answer: input.answer,
      source_excerpt: input.sourceExcerpt,
      rank: input.rank ?? "N",
    })
    .eq("id", input.id);

  if (error) {
    throw new Error(error.message);
  }
}

export async function updateSupabaseCardRank(id: string, rank: CardRank, userId: string) {
  const card = await getSupabaseCardById(id, userId);

  if (!card) {
    throw new Error("I couldn't find that flashcard anymore.");
  }

  const supabase = getStudyArtifactsClient();
  const { error } = await supabase.from("cards").update({ rank }).eq("id", id);

  if (error) {
    throw new Error(error.message);
  }
}

export async function updateSupabaseCardSchedule(input: {
  id: string;
  dueAt: string;
  intervalDays: number;
  ease: number;
  repetitions: number;
  lastReviewedAt: string;
}, userId: string) {
  const card = await getSupabaseCardById(input.id, userId);

  if (!card) {
    throw new Error("I couldn't find that flashcard anymore.");
  }

  const supabase = getStudyArtifactsClient();
  const { error } = await supabase
    .from("cards")
    .update({
      due_at: input.dueAt,
      interval_days: input.intervalDays,
      ease: input.ease,
      repetitions: input.repetitions,
      last_reviewed_at: input.lastReviewedAt,
    })
    .eq("id", input.id);

  if (error) {
    throw new Error(error.message);
  }
}

export async function deleteSupabaseCard(id: string, userId: string) {
  const card = await getSupabaseCardById(id, userId);

  if (!card) {
    return;
  }

  const supabase = getStudyArtifactsClient();
  const { error } = await supabase.from("cards").delete().eq("id", id);

  if (error) {
    throw new Error(error.message);
  }
}

export async function deleteAllSupabaseCards(userId: string) {
  const supabase = getStudyArtifactsClient();
  const { data, error: selectError } = await supabase
    .from("materials")
    .select("id")
    .eq("user_id", userId);

  if (selectError) {
    throw new Error(selectError.message);
  }

  const materialIds = (data ?? []).map((row) => String(row.id));

  if (materialIds.length === 0) {
    return 0;
  }

  const { count, error } = await supabase
    .from("cards")
    .delete({ count: "exact" })
    .in("material_id", materialIds);

  if (error) {
    throw new Error(error.message);
  }

  return count ?? 0;
}

export async function insertSupabaseReviewLog(input: {
  userId: string;
  cardId: string;
  rating: number;
  dueBefore: string;
  dueAfter: string;
}) {
  const supabase = getStudyArtifactsClient();
  await assertSupabaseCardOwnership(supabase, input.userId, input.cardId);

  const { error } = await supabase.from("review_logs").insert({
    id: crypto.randomUUID(),
    card_id: input.cardId,
    rating: input.rating,
    due_before: input.dueBefore,
    due_after: input.dueAfter,
    created_at: new Date().toISOString(),
  });

  if (error) {
    throw new Error(error.message);
  }
}

export async function listSupabaseReviewHeatmapDays(userId: string, limit = 120): Promise<ReviewDay[]> {
  const supabase = getStudyArtifactsClient();
  const { data, error } = await supabase
    .from("review_logs")
    .select("rating,created_at,cards!inner(materials!inner(user_id))")
    .eq("cards.materials.user_id", userId)
    .order("created_at", { ascending: false })
    .limit(limit * 50);

  if (error) {
    throw new Error(error.message);
  }

  const map = new Map<string, { reviews: number; ratingTotal: number }>();
  for (const row of (data ?? []) as Array<{ rating?: number; created_at?: string }>) {
    if (!row.created_at) {
      continue;
    }
    const date = row.created_at.slice(0, 10);
    const current = map.get(date) ?? { reviews: 0, ratingTotal: 0 };
    current.reviews += 1;
    current.ratingTotal += Number(row.rating ?? 0);
    map.set(date, current);
  }

  return Array.from(map.entries())
    .map(([date, day]) => ({
      date,
      reviews: day.reviews,
      averageRating: Number((day.ratingTotal / Math.max(day.reviews, 1)).toFixed(2)),
    }))
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-limit);
}

function toCustomMaterialRecord(row: {
  id: string;
  title: string;
  subject: string | null;
  category: MaterialRecord["category"];
  folder_id: string | null;
  file_name: string | null;
  mime_type: string | null;
  file_path: string | null;
  preview: string;
  word_count: number;
  created_at: string;
}): MaterialRecord {
  return {
    id: row.id,
    title: row.title,
    subject: row.subject,
    category: row.category,
    folderId: row.folder_id,
    folderName: null,
    fileName: row.file_name,
    mimeType: row.mime_type,
    filePath: row.file_path,
    preview: row.preview,
    wordCount: row.word_count,
    createdAt: row.created_at,
  };
}

export async function getOrCreateSupabaseCustomMaterial(userId: string): Promise<MaterialRecord> {
  const supabase = getStudyArtifactsClient();
  const { data: existing, error: existingError } = await supabase
    .from("materials")
    .select("id,title,subject,category,folder_id,file_name,mime_type,file_path,preview,content,word_count,created_at")
    .eq("user_id", userId)
    .eq("title", "Personal Flashcards")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (existingError) {
    throw new Error(existingError.message);
  }

  if (existing) {
    return toCustomMaterialRecord(existing as Parameters<typeof toCustomMaterialRecord>[0]);
  }

  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  await insertSupabaseMaterial({
    id,
    userId,
    title: "Personal Flashcards",
    subject: "Self-authored",
    category: "textbook",
    folderId: null,
    fileName: null,
    mimeType: null,
    filePath: null,
    preview: "Your own handcrafted flashcards live here.",
    content: "This material stores flashcards you created manually inside the app.",
    wordCount: 11,
    createdAt,
  });

  return {
    id,
    title: "Personal Flashcards",
    subject: "Self-authored",
    category: "textbook",
    folderId: null,
    folderName: null,
    fileName: null,
    mimeType: null,
    filePath: null,
    preview: "Your own handcrafted flashcards live here.",
    wordCount: 11,
    createdAt,
  };
}
