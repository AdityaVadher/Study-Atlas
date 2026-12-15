import { z } from "zod";
import { getCurrentAccountUser } from "@/lib/auth";
import { isAdminUser } from "@/lib/admin";
import { checkRateLimit } from "@/lib/rate-limit";
import { readerDb, visibleDocuments } from "@/lib/reader";
import type { Question } from "@/lib/reader-types";

export const maxDuration = 60;
const id = z.uuid();
const page = z.int().positive();
const coordinate = z.number().min(0).max(1);
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("upload") }),
  z.object({
    action: z.literal("register"),
    id,
    title: z.string().trim().min(1).max(180),
    kind: z.enum(["Module", "Samsung Notes", "Past paper", "MTP", "RTP"]),
    published: z.boolean(),
    mapping: z.string().max(150000),
  }),
  z.object({ action: z.literal("done"), id, done: z.boolean() }),
  z.object({ action: z.literal("open"), id }),
  z.object({ action: z.literal("load"), id, page }),
  z.object({
    action: z.literal("save"),
    id,
    page,
    revision: id.nullable(),
    value: z
      .array(
        z.object({
          tool: z.enum(["Pen", "Highlight"]),
          colour: z.string().regex(/^#[a-fA-F0-9]{6}$/).optional(),
          width: z.number().min(0.5).max(48).optional(),
          points: z
            .array(z.tuple([coordinate, coordinate]))
            .min(1)
            .max(20000),
        }),
      )
      .max(5000),
  }),
]);
function fail(error: string, status = 400) {
  return Response.json({ error }, { status });
}
export async function POST(req: Request) {
  const user = await getCurrentAccountUser({ refreshCookies: true });
  if (!user) return fail("Sign in again.", 401);
  const owner = req.headers.get("X-Study-Owner");
  if (owner && owner !== user.id) return fail("Sign back into the original account.", 403);
  if (!req.headers.get("content-type")?.startsWith("application/json"))
    return fail("Expected JSON");
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail("Check the fields or annotation size.");
  const b = parsed.data;
  const db = readerDb(),
    storage = db.storage.from("atlas-reader");
  try {
    if (b.action === "upload" || b.action === "register") {
      const allowed = await checkRateLimit({
        key: "reader:" + b.action + ":" + user.id,
        limit: 20,
        windowMs: 3600000,
      });
      if (!allowed.ok) return fail("Try again later.", 429);
      if (b.action === "upload") {
        const id = crypto.randomUUID();
        const { data, error } = await storage.createSignedUploadUrl(
          user.id + "/" + id + ".pdf",
        );
        if (error) throw error;
        return Response.json({ id, url: data.signedUrl });
      }
      if ((b.published || b.mapping) && !isAdminUser(user))
        return fail("Admin access required.", 403);
      const path = user.id + "/" + b.id + ".pdf";
      const { data: file, error } = await storage.download(path);
      if (error || !file) return fail("Upload a PDF first.");
      if (
        file.size > 52428800 ||
        !(await file.slice(0, 5).text()).startsWith("%PDF-")
      )
        return fail("Choose a valid PDF up to 50 MB.");
      const { PDFParse } = await import("pdf-parse");
      const parser = new PDFParse({
        data: new Uint8Array(await file.arrayBuffer()),
      });
      const texts: string[] = [];
      try {
        const result = await parser.getText();
        for (const p of result.pages) texts.push(p.text.replaceAll("\0", ""));
      } finally {
        await parser.destroy();
      }
      if (!texts.length) return fail("No pages found.");
      const questions: Question[] = [];
      const labels = new Set<string>();
      if (b.mapping) {
        const lines = b.mapping.split(/\r?\n/).filter((s) => s.trim());
        const rows = lines.map((line) => line.split("|").map((v) => v.trim()));
        const keys = [
          ...new Set(rows.flatMap((row) => row.slice(3)).filter(Boolean)),
        ];
        const cards = new Map<string, string>();
        for (let i = 0; i < keys.length; i += 40) {
          const { data, error } = await db
            .from("study_cards")
            .select("id,external_key")
            .is("owner_id", null)
            .eq("status", "active")
            .in("external_key", keys.slice(i, i + 40));
          if (error) throw error;
          for (const row of data) cards.set(row.external_key, row.id);
        }
        for (const [i, [label, p, y, ...refs]] of rows.entries()) {
          const page = Number(p),
            top = Number(y);
          if (
            !label ||
            labels.has(label) ||
            !Number.isInteger(page) ||
            page < 1 ||
            page > texts.length ||
            !y ||
            !Number.isFinite(top) ||
            top < 0 ||
            top >= 100 ||
            refs.some((k) => !cards.has(k))
          )
            return fail(
              "Check the question, page, offset and official card keys on line " +
                (i + 1) +
                ".",
            );
          labels.add(label);
          questions.push({
            label,
            page,
            top,
            cards: refs.map((k) => cards.get(k)!),
          });
        }
      }
      const { error: insert } = await db
        .from("reader_documents")
        .insert({
          id: b.id,
          title: b.title,
          kind: b.kind,
          owner_id: user.id,
          published: b.published,
          pages: texts.length,
          page_text: texts,
          questions,
        });
      if (insert) throw insert;
      return Response.json({ ok: true });
    }
    const { data: doc, error } = await visibleDocuments(user.id)
      .eq("id", b.id)
      .maybeSingle();
    if (error) throw error;
    if (!doc) return fail("Document unavailable.", 404);
    if (b.action === "open") {
      const { data, error } = await storage.createSignedUrl(
        doc.owner_id + "/" + doc.id + ".pdf",
        180,
      );
      if (error) throw error;
      return Response.json(
        { url: data.signedUrl },
        { headers: { "Cache-Control": "private, no-store" } },
      );
    }
    const key = {
      user_id: user.id,
      document_id: b.id,
      page: b.action === "done" ? 0 : b.page,
    };
    if (key.page > doc.pages) return fail("Invalid page.");
    const marks = db.from("reader_marks");
    if (b.action === "done") {
      const { error } = await marks.upsert({ ...key, value: b.done });
      if (error) throw error;
      return Response.json({ ok: true });
    }
    if (b.action === "load") {
      const { data, error } = await marks
        .select("value,revision")
        .match(key)
        .maybeSingle();
      if (error) throw error;
      return Response.json(data ?? { value: [], revision: null });
    }
    const revision = crypto.randomUUID();
    const write = b.revision
      ? marks
          .update({ value: b.value, revision })
          .match(key)
          .eq("revision", b.revision)
      : marks.insert({ ...key, value: b.value, revision });
    const { data, error: saveError } = await write
      .select("revision")
      .maybeSingle();
    if (saveError && saveError.code !== "23505") throw saveError;
    if (!data) {
      const { data: cloud, error } = await marks.select("value,revision").match(key).maybeSingle();
      if (error || !cloud) throw error ?? new Error("Missing page");
      return Response.json({ error: "Page changed on another device.", cloud }, { status: 409 });
    }
    return Response.json({ revision });
  } catch {
    return fail(
      "Could not process the document. Check the file and try again.",
      500,
    );
  }
}
