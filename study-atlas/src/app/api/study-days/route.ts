import { z } from "zod";
import { listSupabaseStudyDays } from "@/lib/supabase-productivity";
import { NextResponse } from "next/server";

import { requireCurrentAccountUser } from "@/lib/auth";
import { saveStudyDay } from "@/lib/materials";

export async function POST(request: Request) {
  try {
    const user = await requireCurrentAccountUser();
    const owner = request.headers.get("X-Study-Owner");
    if (owner && owner !== user.id)
      return NextResponse.json(
        { error: "Account changed. Reload before saving." },
        { status: 409 },
      );
    const body = (await request.json()) as unknown;
    if (body && typeof body === "object" && "completeTask" in body) {
      const { date, id } = z
        .object({ date: z.iso.date(), id: z.string().min(1) })
        .parse(body.completeTask);
      const [day] = await listSupabaseStudyDays(user.id, date, date);
      if (!day?.tasks.some((t) => t.id === id))
        return NextResponse.json(
          { error: "Task no longer exists." },
          { status: 404 },
        );
      await saveStudyDay(user.id, {
        date,
        expected: day.updatedAt,
        tasks: day.tasks.map((t) =>
          t.id === id ? { ...t, completed: true } : t,
        ),
      });
      return NextResponse.json({ ok: true });
    }
    const studyDay = await saveStudyDay(user.id, body);

    return NextResponse.json({ studyDay });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "The study day could not be saved.",
      },
      {
        status:
          error instanceof Error && error.message.startsWith("Plan changed")
            ? 409
            : 400,
      },
    );
  }
}
