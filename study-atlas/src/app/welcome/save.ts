"use server";

import { z } from "zod";
import { requireCurrentAccountUser, updateAccountProfile } from "@/lib/auth";
import { invalidateUserDataCache } from "@/lib/materials";
import { updateSupabaseAppSettings } from "@/lib/supabase-productivity";

const preferences = z.object({
  name: z.string().trim().max(80),
  minutes: z.union([z.literal(25), z.literal(60), z.literal(120)]).optional(),
});

export async function saveWelcome(owner: string, input: unknown) {
  const parsed = preferences.safeParse(input);
  if (!parsed.success || parsed.data.name.length === 1) return "Use 2 to 80 characters or leave your name blank.";
  const {name, minutes} = parsed.data;
  try {
    const user = await requireCurrentAccountUser();
    if (owner !== user.id) return "Your account changed. Refresh before saving.";
    if (name && name !== user.name) await updateAccountProfile(user.id, { name, avatarUrl: user.avatarUrl });
    if (minutes) {
      await updateSupabaseAppSettings(user.id, {dailyFocusMinutes: minutes});
      invalidateUserDataCache(user.id);
    }
    return null;
  } catch {
    return "We couldn’t save everything. Try again or skip for now.";
  }
}
