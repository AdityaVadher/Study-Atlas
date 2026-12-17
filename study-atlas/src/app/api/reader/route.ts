import { z } from "zod";
import { getCurrentAccountUser } from "@/lib/auth";
import { isAdminUser } from "@/lib/admin";
import { checkRateLimit } from "@/lib/rate-limit";
import { readerDb, visibleDocuments } from "@/lib/reader";
import { isNoteDocument, noteBackgrounds, type Question } from "@/lib/reader-types";

export const maxDuration = 60;
const id = z.uuid();
const page = z.int().positive();
const coordinate = z.number().min(0).max(1);
const sideBlock = z.discriminatedUnion("kind", [
  z.object({ id, kind: z.literal("text"), text: z.string().max(20000) }),
  z.object({
    id, kind: z.literal("clip"), path: z.string().max(300), page,
    rect: z.tuple([coordinate, coordinate, coordinate, coordinate]),
    width: z.int().min(1).max(4000), height: z.int().min(1).max(8000),
  }),
]);
type SideBlock = z.infer<typeof sideBlock>;
const clipPath = (user: string, doc: string) =>
  new RegExp("^" + user + "/side-notes/" + doc + "/[0-9a-f-]{36}\\.(webp|png)$");
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("upload") }),
  z.object({
    action: z.literal("register"),
    id,
    title: z.string().trim().min(1).max(180),
    kind: z.enum(["Module", "Samsung Notes", "Past paper", "MTP", "RTP"]),
    published: z.boolean(),
    mapping: z.string().max(150000),
    folderId: id.nullish(),
  }),
  z.object({ action: z.literal("new-note"), title: z.string().trim().max(180), folderId: id.nullable() }),
  z.object({ action: z.literal("create-folder"), name: z.string().trim().min(1).max(100), folderId: id.nullable() }),
  z.object({ action: z.literal("move"), id, type: z.enum(["reader", "guide", "file"]), folderId: id.nullable() }),
  z.object({ action: z.literal("background"), id, background: z.enum(noteBackgrounds) }),
  z.object({ action: z.literal("position"), id, type: z.enum(["reader", "guide", "file"]), page }),
  z.object({ action: z.literal("done"), id, done: z.boolean() }),
  z.object({ action: z.literal("open"), id }),
  z.object({ action: z.literal("load"), id, page }),
  z.object({ action: z.literal("side-load"), id }),
  z.object({ action: z.literal("side-save"), id, blocks: z.array(sideBlock).max(400) }),
  z.object({
    action: z.literal("side-clip"), id, clip: id,
    data: z.string().max(4_000_000).regex(/^data:image\/(webp|png);base64,[A-Za-z0-9+/=]+$/),
  }),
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
    if ("folderId" in b && b.folderId) {
      const { data, error } = await db.from("folders").select("id")
        .eq("user_id", user.id).eq("id", b.folderId).maybeSingle();
      if (error) throw error;
      if (!data) return fail("Folder unavailable.", 404);
    }
    if (b.action === "new-note") {
      const { data, error } = await db.from("reader_documents").insert({
        owner_id: user.id,
        id: crypto.randomUUID(),
        kind: "Handwritten",
        title: b.title || "Untitled note",
        folder_id: b.folderId,
        pages: 1,
        page_text: [""],
      }).select("id").single();
      if (error) throw error;
      return Response.json({ id: data.id });
    }
    if (b.action === "create-folder") {
      const { data, error } = await db.from("folders")
        .insert({ name: b.name, user_id: user.id, parent_id: b.folderId })
        .select("id").single();
      if (error?.code === "23505") return fail("A folder with that name already exists.");
      if (error) throw error;
      const { invalidateUserDataCache } = await import("@/lib/materials");
      invalidateUserDataCache(user.id);
      return Response.json({ id: data.id });
    }
    if (b.action === "move") {
      const table = { reader: "reader_documents", guide: "materials", file: "lecture_notes" }[b.type];
      const { data, error } = await db.from(table).update({ folder_id: b.folderId })
        .eq(b.type === "reader" ? "owner_id" : "user_id", user.id)
        .eq("id", b.id).select("id").maybeSingle();
      if (error) throw error;
      if (!data) return fail("Note unavailable.", 404);
      if (b.type !== "reader") {
        const { invalidateUserDataCache } = await import("@/lib/materials");
        invalidateUserDataCache(user.id);
      }
      return Response.json({ ok: true });
    }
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
          folder_id: b.folderId ?? null,
          published: b.published,
          pages: texts.length,
          page_text: texts,
          questions,
        });
      if (insert) throw insert;
      return Response.json({ ok: true });
    }
    if (b.action === "position") {
      if (b.type === "reader") {
        const { data, error } = await visibleDocuments(user.id).eq("id", b.id).maybeSingle();
        if (error) throw error;
        if (!data || !isNoteDocument(data.kind) || b.page > data.pages)
          return fail("Note page unavailable.", 404);
      } else {
        const table = b.type === "guide" ? "materials" : "lecture_notes";
        const { data, error } = await db.from(table).select("id")
          .eq("user_id", user.id).eq("id", b.id).maybeSingle();
        if (error) throw error;
        if (!data || b.page !== 1) return fail("Note unavailable.", 404);
      }
      const { error } = await db.from("notes_position").upsert({
        user_id: user.id, document_id: b.id, document_type: b.type, page: b.page,
      });
      if (error) throw error;
      return Response.json({ ok: true });
    }
    const { data: doc, error } = await visibleDocuments(user.id)
      .eq("id", b.id)
      .maybeSingle();
    if (error) throw error;
    if (!doc) return fail("Document unavailable.", 404);
    if (b.action === "background") {
      if (doc.owner_id !== user.id || doc.kind !== "Handwritten")
        return fail("This note cannot be changed.", 403);
      const { error } = await db.from("reader_documents")
        .update({ background: b.background }).eq("id", b.id).eq("owner_id", user.id);
      if (error) throw error;
      return Response.json({ ok: true });
    }
    if (b.action === "open") {
      if (doc.kind === "Handwritten") return fail("This note has no PDF.", 404);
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
    if (b.action === "side-load") {
      const { data, error } = await db.from("side_notes").select("blocks,updated_at")
        .eq("user_id", user.id).eq("document_id", b.id).maybeSingle();
      if (error) throw error;
      const blocks = (data?.blocks ?? []) as SideBlock[];
      const paths = blocks.flatMap((block) => block.kind === "clip" ? [block.path] : []);
      const signed = new Map<string, string>();
      if (paths.length) {
        const { data: urls, error: urlError } = await storage.createSignedUrls(paths, 3600);
        if (urlError) throw urlError;
        for (const url of urls) if (url.path && url.signedUrl) signed.set(url.path, url.signedUrl);
      }
      return Response.json(
        {
          blocks: blocks.map((block) => block.kind === "clip" ? { ...block, src: signed.get(block.path) ?? "" } : block),
          updatedAt: data?.updated_at ?? null,
        },
        { headers: { "Cache-Control": "private, no-store" } },
      );
    }
    if (b.action === "side-clip") {
      const allowed = await checkRateLimit({ key: "reader:side-clip:" + user.id, limit: 300, windowMs: 3600000 });
      if (!allowed.ok) return fail("Try again later.", 429);
      const png = b.data.startsWith("data:image/png");
      const bytes = Buffer.from(b.data.slice(b.data.indexOf(",") + 1), "base64");
      const magic = png
        ? bytes.subarray(0, 4).toString("binary") === "\x89PNG"
        : bytes.subarray(0, 4).toString("ascii") === "RIFF" && bytes.subarray(8, 12).toString("ascii") === "WEBP";
      if (!magic || bytes.length > 3_000_000) return fail("Choose a smaller clip.");
      const path = user.id + "/side-notes/" + b.id + "/" + b.clip + (png ? ".png" : ".webp");
      const { error } = await storage.upload(path, bytes, { contentType: png ? "image/png" : "image/webp", upsert: true });
      if (error) throw error;
      return Response.json({ path });
    }
    if (b.action === "side-save") {
      const pattern = clipPath(user.id, b.id);
      if (b.blocks.some((block) => block.kind === "clip" && (!pattern.test(block.path) || block.page > doc.pages)))
        return fail("Clip unavailable.");
      const notes = db.from("side_notes");
      const { data: before, error: readError } = await notes.select("blocks")
        .eq("user_id", user.id).eq("document_id", b.id).maybeSingle();
      if (readError) throw readError;
      const kept = new Set(b.blocks.flatMap((block) => block.kind === "clip" ? [block.path] : []));
      const removed = ((before?.blocks ?? []) as SideBlock[])
        .flatMap((block) => block.kind === "clip" && !kept.has(block.path) && pattern.test(block.path) ? [block.path] : []);
      const preview = b.blocks.flatMap((block) => block.kind === "text" ? [block.text.trim()] : [])
        .find(Boolean)?.replace(/\s+/g, " ").slice(0, 200) ?? "";
      if (!kept.size && !preview) {
        const { error } = await notes.delete().eq("user_id", user.id).eq("document_id", b.id);
        if (error) throw error;
      } else {
        const { error } = await notes.upsert({
          user_id: user.id, document_id: b.id, blocks: b.blocks, preview,
          clip_count: kept.size, updated_at: new Date().toISOString(),
        });
        if (error) throw error;
      }
      if (removed.length) await storage.remove(removed);
      return Response.json({ ok: true });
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
