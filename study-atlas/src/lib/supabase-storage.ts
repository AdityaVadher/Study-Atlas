import "server-only";

import { createSupabaseAdminClient } from "@/lib/supabase";

export type UserStoragePreference = "google-drive";

export type UserDriveConnection = {
  userId: string;
  email: string | null;
  folderId: string;
  refreshToken: string;
  connectedAt: string;
  updatedAt: string;
};

function getStorageClient() {
  const supabase = createSupabaseAdminClient();

  if (!supabase) {
    throw new Error("Supabase admin client is not configured.");
  }

  return supabase;
}

export async function getSupabaseUserStoragePreference(userId: string): Promise<UserStoragePreference> {
  const supabase = getStorageClient();
  const { data, error } = await supabase
    .from("app_settings")
    .select("value")
    .eq("user_id", userId)
    .eq("key", "storageProvider")
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  return data?.value === "google-drive" ? "google-drive" : "google-drive";
}

export async function setSupabaseUserStoragePreference(
  userId: string,
  provider: UserStoragePreference,
): Promise<UserStoragePreference> {
  const supabase = getStorageClient();
  const { error } = await supabase.from("app_settings").upsert(
    {
      user_id: userId,
      key: "storageProvider",
      value: provider,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id,key" },
  );

  if (error) {
    throw new Error(error.message);
  }

  return provider;
}

export async function getSupabaseUserDriveConnection(userId: string): Promise<UserDriveConnection | null> {
  const supabase = getStorageClient();
  const { data, error } = await supabase
    .from("user_drive_connections")
    .select("user_id,connected_email,folder_id,refresh_token,connected_at,updated_at")
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  if (!data) {
    return null;
  }

  return {
    userId: String(data.user_id),
    email: typeof data.connected_email === "string" ? data.connected_email : null,
    folderId: String(data.folder_id),
    refreshToken: String(data.refresh_token),
    connectedAt: String(data.connected_at),
    updatedAt: String(data.updated_at),
  };
}

export async function upsertSupabaseUserDriveConnection(input: {
  userId: string;
  email: string | null;
  folderId: string;
  refreshToken: string;
}): Promise<UserDriveConnection> {
  const supabase = getStorageClient();
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from("user_drive_connections")
    .upsert(
      {
        user_id: input.userId,
        connected_email: input.email,
        folder_id: input.folderId,
        refresh_token: input.refreshToken,
        connected_at: now,
        updated_at: now,
      },
      { onConflict: "user_id" },
    )
    .select("user_id,connected_email,folder_id,refresh_token,connected_at,updated_at")
    .single();

  if (error) {
    throw new Error(error.message);
  }

  await setSupabaseUserStoragePreference(input.userId, "google-drive");

  return {
    userId: String(data.user_id),
    email: typeof data.connected_email === "string" ? data.connected_email : null,
    folderId: String(data.folder_id),
    refreshToken: String(data.refresh_token),
    connectedAt: String(data.connected_at),
    updatedAt: String(data.updated_at),
  };
}

export async function deleteSupabaseUserDriveConnection(userId: string) {
  const supabase = getStorageClient();
  const { error } = await supabase.from("user_drive_connections").delete().eq("user_id", userId);

  if (error) {
    throw new Error(error.message);
  }
}
