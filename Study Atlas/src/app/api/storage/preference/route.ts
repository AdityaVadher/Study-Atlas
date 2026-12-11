import { NextResponse } from "next/server";
import { z } from "zod";

import { requireCurrentAccountUser } from "@/lib/auth";
import {
  deleteSupabaseUserDriveConnection,
  getSupabaseUserDriveConnection,
  getSupabaseUserStoragePreference,
  setSupabaseUserStoragePreference,
} from "@/lib/supabase-storage";

export const dynamic = "force-dynamic";

const preferenceSchema = z.object({
  provider: z.enum(["google-drive"]),
});

async function payload(userId: string) {
  const connection = await getSupabaseUserDriveConnection(userId);
  return {
    preference: await getSupabaseUserStoragePreference(userId),
    drive: connection
      ? {
          connected: true,
          email: connection.email,
          folderId: connection.folderId,
          connectedAt: connection.connectedAt,
        }
      : { connected: false },
  };
}

export async function GET() {
  const user = await requireCurrentAccountUser();
  return NextResponse.json(await payload(user.id));
}

export async function POST(request: Request) {
  try {
    const user = await requireCurrentAccountUser();
    const parsed = preferenceSchema.parse(await request.json());

    if (!(await getSupabaseUserDriveConnection(user.id))) {
      return NextResponse.json(
        { error: "Connect Google Drive before choosing it as your storage location." },
        { status: 400 },
      );
    }

    await setSupabaseUserStoragePreference(user.id, parsed.provider);
    return NextResponse.json(await payload(user.id));
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Storage preference could not be saved." },
      { status: 400 },
    );
  }
}

export async function DELETE() {
  try {
    const user = await requireCurrentAccountUser();
    await deleteSupabaseUserDriveConnection(user.id);
    return NextResponse.json(await payload(user.id));
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Google Drive could not be disconnected." },
      { status: 400 },
    );
  }
}
