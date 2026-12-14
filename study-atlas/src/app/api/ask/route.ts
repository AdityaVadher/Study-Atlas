import { getCurrentAccountUser } from "@/lib/auth";
import { readerDb } from "@/lib/reader";
import { answerWithPassages } from "@/lib/llm-study";
import { verifiedAnswers, type Passage } from "@/lib/evidence";
import { checkRateLimit } from "@/lib/rate-limit";
import { z } from "zod";

export async function POST(request: Request) {
  const user = await getCurrentAccountUser({ refreshCookies: true });
  if (!user) return Response.json({ error: "Sign in first." }, { status: 401 });
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return new Response(null, { status: 415 });
  const input = z
    .object({ question: z.string().trim().min(3).max(400) })
    .safeParse(await request.json().catch(() => null));
  if (!input.success)
    return Response.json(
      { error: "Ask a question in 3 to 400 characters." },
      { status: 400 },
    );
  const limit = await checkRateLimit({
    key: "ask:" + user.id,
    limit: 15,
    windowMs: 60000,
  });
  if (!limit.ok)
    return Response.json({ error: "Try again in a minute." }, { status: 429 });
  const { question } = input.data;
  const { data, error } = await readerDb().rpc("study_passages", {
    student: user.id,
    question,
  });
  if (error)
    return Response.json(
      { error: "Could not search your study sources." },
      { status: 503 },
    );
  const sources: Passage[] = data;
  const choices = sources.length
    ? await answerWithPassages(
        question,
        sources.map((s) => s.passage),
      ).catch(() => null)
    : [];
  const answers = verifiedAnswers(sources, choices ?? []);
  return Response.json(
    {
      answers,
      unavailable: choices === null,
      matches: answers.length ? [] : sources.slice(0, 3),
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
