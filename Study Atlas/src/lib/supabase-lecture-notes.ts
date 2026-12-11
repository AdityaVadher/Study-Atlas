import "server-only";

import { createSupabaseAdminClient } from "@/lib/supabase";
import type { LectureNoteRecord } from "@/lib/types";

const lectureNoteSelect = `
  id,
  user_id,
  title,
  folder_id,
  material_id,
  drive_url,
  file_name,
  mime_type,
  local_path,
  preview,
  created_at,
  folders(name),
  materials(title)
`;

function getLectureNotesClient() {
  const supabase = createSupabaseAdminClient();

  if (!supabase) {
    throw new Error("Supabase admin client is not configured.");
  }

  return supabase;
}

function normalizeLectureNoteRow(row: Record<string, unknown>): LectureNoteRecord {
  const folder = row.folders as { name?: string | null } | null;
  const material = row.materials as { title?: string | null } | null;

  return {
    id: String(row.id),
    title: String(row.title),
    folderId: typeof row.folder_id === "string" ? row.folder_id : null,
    folderName: folder?.name ?? null,
    materialId: typeof row.material_id === "string" ? row.material_id : null,
    materialTitle: material?.title ?? null,
    driveUrl: typeof row.drive_url === "string" ? row.drive_url : null,
    fileName: typeof row.file_name === "string" ? row.file_name : null,
    mimeType: typeof row.mime_type === "string" ? row.mime_type : null,
    localPath: typeof row.local_path === "string" ? row.local_path : null,
    preview: String(row.preview ?? ""),
    createdAt: String(row.created_at),
  };
}

async function assertLectureNoteParentOwnership(input: {
  supabase: ReturnType<typeof getLectureNotesClient>;
  userId: string;
  folderId: string | null;
  materialId: string | null;
}) {
  if (input.folderId) {
    const { data, error } = await input.supabase
      .from("folders")
      .select("id")
      .eq("id", input.folderId)
      .eq("user_id", input.userId)
      .maybeSingle();

    if (error) {
      throw new Error(error.message);
    }

    if (!data) {
      throw new Error("Choose a folder from your own workspace.");
    }
  }

  if (input.materialId) {
    const { data, error } = await input.supabase
      .from("materials")
      .select("id")
      .eq("id", input.materialId)
      .eq("user_id", input.userId)
      .maybeSingle();

    if (error) {
      throw new Error(error.message);
    }

    if (!data) {
      throw new Error("Choose a material from your own workspace.");
    }
  }
}

export async function listSupabaseLectureNotes(userId: string): Promise<LectureNoteRecord[]> {
  const supabase = getLectureNotesClient();
  const { data, error } = await supabase
    .from("lecture_notes")
    .select(lectureNoteSelect)
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  return ((data ?? []) as Record<string, unknown>[]).map(normalizeLectureNoteRow);
}

export async function getSupabaseLectureNoteById(id: string, userId: string): Promise<LectureNoteRecord | null> {
  const supabase = getLectureNotesClient();
  const { data, error } = await supabase
    .from("lecture_notes")
    .select(lectureNoteSelect)
    .eq("id", id)
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  return data ? normalizeLectureNoteRow(data as Record<string, unknown>) : null;
}

export async function insertSupabaseLectureNote(input: {
  userId: string;
  title: string;
  folderId: string | null;
  materialId: string | null;
  driveUrl: string | null;
  fileName: string | null;
  mimeType: string | null;
  localPath: string | null;
  preview: string;
}): Promise<LectureNoteRecord> {
  const supabase = getLectureNotesClient();
  await assertLectureNoteParentOwnership({
    supabase,
    userId: input.userId,
    folderId: input.folderId,
    materialId: input.materialId,
  });

  const { data, error } = await supabase
    .from("lecture_notes")
    .insert({
      id: crypto.randomUUID(),
      user_id: input.userId,
      title: input.title,
      folder_id: input.folderId,
      material_id: input.materialId,
      drive_url: input.driveUrl,
      file_name: input.fileName,
      mime_type: input.mimeType,
      local_path: input.localPath,
      preview: input.preview,
      created_at: new Date().toISOString(),
    })
    .select(lectureNoteSelect)
    .single();

  if (error) {
    throw new Error(error.message);
  }

  return normalizeLectureNoteRow(data as Record<string, unknown>);
}

export async function deleteSupabaseLectureNote(id: string, userId: string): Promise<LectureNoteRecord | null> {
  const existing = await getSupabaseLectureNoteById(id, userId);

  if (!existing) {
    return null;
  }

  const supabase = getLectureNotesClient();
  const { error } = await supabase.from("lecture_notes").delete().eq("id", id).eq("user_id", userId);

  if (error) {
    throw new Error(error.message);
  }

  return existing;
}
