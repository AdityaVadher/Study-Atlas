import { NextResponse } from "next/server";
import { z } from "zod";

import { requireCurrentAccountUser } from "@/lib/auth";
import {
  getUserDriveConnection,
  getUserStoragePreference,
  updateUserStoragePreference,
} from "@/lib/db";

export const dynamic = "force-dynamic";

const preferenceSchema = z.object({
  provider: z.enum(["local", "google-drive"]),
});

function payload(userId: string) {
  const connection = getUserDriveConnection(userId);
  return {
    preference: getUserStoragePreference(userId),
    drive: connection
      ? {
          connected: true,
          email: connection.connected_email,
          folderId: connection.folder_id,
          connectedAt: connection.connected_at,
        }
      : { connected: false },
  };
}

export async function GET() {
  const user = await requireCurrentAccountUser();
  return NextResponse.json(payload(user.id));
}

export async function POST(request: Request) {
  try {
    const user = await requireCurrentAccountUser();
    const parsed = preferenceSchema.parse(await request.json());

    if (parsed.provider === "google-drive" && !getUserDriveConnection(user.id)) {
      return NextResponse.json(
        { error: "Connect Google Drive before choosing it as your storage location." },
        { status: 400 },
      );
    }

    updateUserStoragePreference(user.id, parsed.provider);
    return NextResponse.json(payload(user.id));
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Storage preference could not be saved." },
      { status: 400 },
    );
  }
}
