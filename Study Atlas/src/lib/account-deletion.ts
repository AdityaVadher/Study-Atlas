import "server-only";

import { z } from "zod";

import { createSupabaseAdminClient } from "@/lib/supabase";

const deletionRequestKey = "accountDeletionRequest";

const deletionRequestSchema = z.object({
  confirmation: z.string().trim(),
  reason: z.string().trim().max(1000).optional(),
});

function getAccountDeletionClient() {
  const supabase = createSupabaseAdminClient();

  if (!supabase) {
    throw new Error("Supabase is not configured.");
  }

  return supabase;
}

export async function requestAccountDeletion(userId: string, email: string, input: unknown) {
  const parsed = deletionRequestSchema.parse(input);

  if (parsed.confirmation !== "DELETE") {
    throw new Error("Type DELETE to confirm the account deletion request.");
  }

  const requestedAt = new Date().toISOString();
  const supabase = getAccountDeletionClient();
  const payload = {
    status: "requested",
    requestedAt,
    email,
    reason: parsed.reason || null,
  };

  const { error } = await supabase.from("app_settings").upsert(
    {
      user_id: userId,
      key: deletionRequestKey,
      value: payload,
      updated_at: requestedAt,
    },
    { onConflict: "user_id,key" },
  );

  if (error) {
    throw new Error(error.message);
  }

  return payload;
}
