import "server-only";

import { createSupabaseAdminClient } from "@/lib/supabase";
import type { FolderRecord, MaterialCategory, MaterialDetail, MaterialRecord } from "@/lib/types";

type SupabaseFolderRow = {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  parent_id?: string | null;
  created_at: string;
};

type SupabaseMaterialRow = {
  id: string;
  user_id: string;
  title: string;
  subject: string | null;
  category: MaterialCategory;
  folder_id: string | null;
  folder_name: string | null;
  file_name: string | null;
  mime_type: string | null;
  file_path: string | null;
  preview: string;
  content: string;
  word_count: number;
  created_at: string;
};

function getMaterialsClient() {
  const supabase = createSupabaseAdminClient();

  if (!supabase) {
    throw new Error("Supabase admin client is not configured.");
  }

  return supabase;
}

function toFolderRecord(row: SupabaseFolderRow): FolderRecord {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    parentId: row.parent_id ?? null,
    createdAt: row.created_at,
  };
}

function toMaterialRecord(row: SupabaseMaterialRow): MaterialRecord {
  return {
    id: row.id,
    title: row.title,
    subject: row.subject,
    category: row.category,
    folderId: row.folder_id,
    folderName: row.folder_name,
    fileName: row.file_name,
    mimeType: row.mime_type,
    filePath: row.file_path,
    preview: row.preview,
    wordCount: row.word_count,
    createdAt: row.created_at,
  };
}

function toMaterialDetail(row: SupabaseMaterialRow): MaterialDetail {
  return {
    ...toMaterialRecord(row),
    content: row.content,
  };
}

const materialSelect = `
  id,
  user_id,
  title,
  subject,
  category,
  folder_id,
  file_name,
  mime_type,
  file_path,
  preview,
  content,
  word_count,
  created_at,
  folders(name)
`;

function normalizeMaterialRow(row: Record<string, unknown>): SupabaseMaterialRow {
  const folder = row.folders as { name?: string | null } | null;
  return {
    id: String(row.id),
    user_id: String(row.user_id),
    title: String(row.title),
    subject: typeof row.subject === "string" ? row.subject : null,
    category: row.category as MaterialCategory,
    folder_id: typeof row.folder_id === "string" ? row.folder_id : null,
    folder_name: folder?.name ?? null,
    file_name: typeof row.file_name === "string" ? row.file_name : null,
    mime_type: typeof row.mime_type === "string" ? row.mime_type : null,
    file_path: typeof row.file_path === "string" ? row.file_path : null,
    preview: String(row.preview ?? ""),
    content: String(row.content ?? ""),
    word_count: Number(row.word_count ?? 0),
    created_at: String(row.created_at),
  };
}

export async function listSupabaseFolders(userId: string): Promise<FolderRecord[]> {
  const supabase = getMaterialsClient();
  const { data, error } = await supabase
    .from("folders")
    .select("id,user_id,name,description,created_at,parent_id")
    .eq("user_id", userId)
    .order("name", { ascending: true });

  if (error) {
    throw new Error(error.message);
  }

  return ((data ?? []) as SupabaseFolderRow[]).map(toFolderRecord);
}

export async function getOrCreateSupabaseFolder(
  userId: string,
  name: string,
  description: string | null = null,
): Promise<FolderRecord | null> {
  const trimmed = name.trim();

  if (!trimmed) {
    return null;
  }

  const supabase = getMaterialsClient();
  const { data: existing, error: existingError } = await supabase
    .from("folders")
    .select("id,user_id,name,description,created_at")
    .eq("user_id", userId)
    .ilike("name", trimmed)
    .maybeSingle();

  if (existingError) {
    throw new Error(existingError.message);
  }

  if (existing) {
    return toFolderRecord(existing as SupabaseFolderRow);
  }

  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  const { data, error } = await supabase
    .from("folders")
    .insert({ id, user_id: userId, name: trimmed, description, created_at: createdAt })
    .select("id,user_id,name,description,created_at")
    .single();

  if (error) {
    throw new Error(error.message);
  }

  return toFolderRecord(data as SupabaseFolderRow);
}

export async function hasSupabaseFolder(userId: string, folderId: string) {
  const supabase = getMaterialsClient();
  const { data, error } = await supabase
    .from("folders")
    .select("id")
    .eq("id", folderId)
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  return Boolean(data);
}

export async function insertSupabaseMaterial(input: {
  id: string;
  userId: string;
  title: string;
  subject: string | null;
  category: MaterialCategory;
  folderId: string | null;
  fileName: string | null;
  mimeType: string | null;
  filePath: string | null;
  preview: string;
  content: string;
  wordCount: number;
  createdAt: string;
}) {
  const supabase = getMaterialsClient();
  const { data: existing, error: existingError } = await supabase
    .from("materials")
    .select("user_id")
    .eq("id", input.id)
    .maybeSingle();

  if (existingError) {
    throw new Error(existingError.message);
  }

  if (existing && String(existing.user_id) !== input.userId) {
    throw new Error("Choose a material from your own workspace.");
  }

  if (input.folderId && !(await hasSupabaseFolder(input.userId, input.folderId))) {
    throw new Error("Choose a folder from your own workspace.");
  }

  const { error } = await supabase.from("materials").upsert(
    {
      id: input.id,
      user_id: input.userId,
      title: input.title,
      subject: input.subject,
      category: input.category,
      folder_id: input.folderId,
      file_name: input.fileName,
      mime_type: input.mimeType,
      file_path: input.filePath,
      preview: input.preview,
      content: input.content,
      word_count: input.wordCount,
      created_at: input.createdAt,
    },
    { onConflict: "id" },
  );

  if (error) {
    throw new Error(error.message);
  }
}

export async function listSupabaseMaterials(userId: string): Promise<MaterialRecord[]> {
  const rows = await listSupabaseMaterialRows(userId);
  return rows.map(toMaterialRecord);
}

export async function listSupabaseMaterialDetails(userId: string): Promise<MaterialDetail[]> {
  const rows = await listSupabaseMaterialRows(userId);
  return rows.map(toMaterialDetail);
}

export async function getSupabaseMaterialById(id: string, userId: string): Promise<MaterialRecord | null> {
  const row = await getSupabaseMaterialRowById(id, userId);
  return row ? toMaterialRecord(row) : null;
}

export async function getSupabaseMaterialDetailById(id: string, userId: string): Promise<MaterialDetail | null> {
  const row = await getSupabaseMaterialRowById(id, userId);
  return row ? toMaterialDetail(row) : null;
}

export async function deleteSupabaseMaterial(id: string, userId: string) {
  const supabase = getMaterialsClient();
  const { error } = await supabase
    .from("materials")
    .delete()
    .eq("id", id)
    .eq("user_id", userId);

  if (error) {
    throw new Error(error.message);
  }
}

async function listSupabaseMaterialRows(userId: string) {
  const supabase = getMaterialsClient();
  const { data, error } = await supabase
    .from("materials")
    .select(materialSelect)
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  return ((data ?? []) as Record<string, unknown>[]).map(normalizeMaterialRow);
}

async function getSupabaseMaterialRowById(id: string, userId: string) {
  const supabase = getMaterialsClient();
  const { data, error } = await supabase
    .from("materials")
    .select(materialSelect)
    .eq("id", id)
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  return data ? normalizeMaterialRow(data as Record<string, unknown>) : null;
}
