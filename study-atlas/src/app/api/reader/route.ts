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
const rect = z.tuple([coordinate, coordinate, coordinate, coordinate]);
/** Blank pages a reader may add after a PDF's own pages, kept per user as ink pages. */
const extraPdfPages = 100;
const clipImage = z.string().max(4_000_000).regex(/^data:image\/(webp|png);base64,[A-Za-z0-9+/=]+$/);
type ClipRow = {
  id: string; document_id: string; page: number; rect: number[]; path: string;
  source_document_id: string | null; source_page: number | null; source_rect: number[] | null;
};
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
  z.object({ action: z.literal("marks"), id }),
  z.object({ action: z.literal("load"), id, page }),
  z.object({ action: z.literal("rename"), id, title: z.string().trim().min(1).max(180) }),
  z.object({ action: z.literal("add-page"), id }),
  z.object({ action: z.literal("side-open"), id }),
  z.object({ action: z.literal("clips"), id }),
  z.object({
    action: z.literal("clip-add"), id, clip: id, page, rect, data: clipImage,
    source: z.object({ id, page, rect }),
  }),
  z.object({ action: z.literal("clip-update"), id, clip: id, page, rect }),
  z.object({ action: z.literal("clip-delete"), id, clip: id }),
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
        if (!data || !isNoteDocument(data.kind) || b.page > data.pages + (data.kind === "Handwritten" ? 0 : extraPdfPages))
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
      // Pages added after the PDF exist once they hold ink, on every device.
      const { data: last, error: lastError } = await db.from("reader_marks").select("page")
        .eq("user_id", user.id).eq("document_id", b.id).gt("page", doc.pages)
        .order("page", { ascending: false }).limit(1).maybeSingle();
      if (lastError) throw lastError;
      return Response.json(
        { url: data.signedUrl, extra: last ? last.page - doc.pages : 0 },
        { headers: { "Cache-Control": "private, no-store" } },
      );
    }
    const owned = doc.owner_id === user.id;
    if (b.action === "rename") {
      if (!owned) return fail("Only your own notes can be renamed.", 403);
      const { error } = await db.from("reader_documents").update({ title: b.title }).eq("id", b.id).eq("owner_id", user.id);
      if (error) throw error;
      return Response.json({ ok: true });
    }
    if (b.action === "add-page") {
      if (!owned || doc.kind !== "Handwritten") return fail("Pages can be added to your handwritten notes.", 403);
      if (doc.pages >= 500) return fail("This note has the maximum number of pages.");
      const { data: full, error: readError } = await db.from("reader_documents").select("page_text").eq("id", b.id).single();
      if (readError) throw readError;
      const pages = doc.pages + 1;
      // Two devices adding at once: only one wins; the other asks to retry.
      const { data: updated, error } = await db.from("reader_documents")
        .update({ pages, page_text: [...((full.page_text as string[] | null) ?? []), ""] })
        .eq("id", b.id).eq("owner_id", user.id).eq("pages", doc.pages).select("pages");
      if (error) throw error;
      if (!updated?.length) return fail("This note changed on another device. Try again.", 409);
      return Response.json({ pages });
    }
    if (b.action === "side-open") {
      if (doc.kind === "Handwritten") return fail("Handwritten notes don't have a side note.");
      // A fresh builder per query: postgrest builders share their URL.
      const links = () => db.from("side_notes");
      const { data: link, error: linkError } = await links().select("note_id")
        .eq("user_id", user.id).eq("document_id", b.id).maybeSingle();
      if (linkError) throw linkError;
      if (link?.note_id) {
        const { data: note, error } = await db.from("reader_documents").select("id,title,pages,background")
          .eq("id", link.note_id).eq("owner_id", user.id).maybeSingle();
        if (error) throw error;
        if (note) return Response.json({ note });
      }
      // A module's note lives where the module lives: its folder for your own PDFs.
      const { data: note, error } = await db.from("reader_documents").insert({
        id: crypto.randomUUID(), owner_id: user.id, kind: "Handwritten",
        title: (doc.title + " — notes").slice(0, 180), folder_id: owned ? doc.folder_id ?? null : null,
        pages: 1, page_text: [""],
      }).select("id,title,pages,background").single();
      if (error) throw error;
      // Two tabs opening the note at once must not leave a stray second note.
      const { data: claimed, error: saveError } = await links()
        .update({ note_id: note.id }).eq("user_id", user.id).eq("document_id", b.id).is("note_id", null).select("note_id");
      if (saveError) throw saveError;
      if (!claimed?.length) {
        const { error: insertError } = await links().insert({ user_id: user.id, document_id: b.id, note_id: note.id });
        if (insertError) {
          await db.from("reader_documents").delete().eq("id", note.id).eq("owner_id", user.id);
          if (insertError.code !== "23505") throw insertError;
          const { data: winner, error: winnerError } = await links().select("note_id").eq("user_id", user.id).eq("document_id", b.id).single();
          if (winnerError) throw winnerError;
          const { data: existing, error: existingError } = await db.from("reader_documents").select("id,title,pages,background")
            .eq("id", winner.note_id).eq("owner_id", user.id).single();
          if (existingError) throw existingError;
          return Response.json({ note: existing });
        }
      }
      return Response.json({ note });
    }
    const clips = () => db.from("note_clips");
    async function signed(rows: ClipRow[]) {
      const urls = new Map<string, string>();
      if (rows.length) {
        const { data, error } = await storage.createSignedUrls(rows.map((row) => row.path), 3600);
        if (error) throw error;
        for (const url of data) if (url.path && url.signedUrl) urls.set(url.path, url.signedUrl);
      }
      return rows.map((row) => ({
        id: row.id, documentId: row.document_id, page: row.page, rect: row.rect, src: urls.get(row.path) ?? "",
        sourceId: row.source_document_id, sourcePage: row.source_page, sourceRect: row.source_rect,
      }));
    }
    const clipFields = "id,document_id,page,rect,path,source_document_id,source_page,source_rect";
    if (b.action === "clips") {
      const { data, error } = await clips().select(clipFields).eq("user_id", user.id)
        .or(`document_id.eq.${b.id},source_document_id.eq.${b.id}`).limit(2000);
      if (error) throw error;
      return Response.json({ clips: await signed(data as ClipRow[]) }, { headers: { "Cache-Control": "private, no-store" } });
    }
    if (b.action === "clip-add" || b.action === "clip-update" || b.action === "clip-delete") {
      if (!owned || doc.kind !== "Handwritten") return fail("Clips go into your handwritten notes.", 403);
      if (b.action !== "clip-delete" && b.page > doc.pages) return fail("Invalid page.");
      if (b.action === "clip-add") {
        const allowed = await checkRateLimit({ key: "reader:clip:" + user.id, limit: 300, windowMs: 3600000 });
        if (!allowed.ok) return fail("Try again later.", 429);
        const { data: source, error: sourceError } = await visibleDocuments(user.id).eq("id", b.source.id).maybeSingle();
        if (sourceError) throw sourceError;
        if (!source || b.source.page > source.pages) return fail("Clip source unavailable.", 404);
        const png = b.data.startsWith("data:image/png");
        const bytes = Buffer.from(b.data.slice(b.data.indexOf(",") + 1), "base64");
        const magic = png
          ? bytes.subarray(0, 4).toString("binary") === "\x89PNG"
          : bytes.subarray(0, 4).toString("ascii") === "RIFF" && bytes.subarray(8, 12).toString("ascii") === "WEBP";
        if (!magic || bytes.length > 3_000_000) return fail("Choose a smaller clip.");
        const path = user.id + "/clips/" + b.id + "/" + b.clip + (png ? ".png" : ".webp");
        const { error: uploadError } = await storage.upload(path, bytes, { contentType: png ? "image/png" : "image/webp", upsert: true });
        if (uploadError) throw uploadError;
        const { data, error } = await clips().insert({
          id: b.clip, user_id: user.id, document_id: b.id, page: b.page, rect: b.rect, path,
          source_document_id: b.source.id, source_page: b.source.page, source_rect: b.source.rect,
        }).select(clipFields).single();
        if (error) throw error;
        return Response.json({ clip: (await signed([data as ClipRow]))[0] });
      }
      if (b.action === "clip-update") {
        const { error } = await clips().update({ page: b.page, rect: b.rect })
          .eq("user_id", user.id).eq("document_id", b.id).eq("id", b.clip);
        if (error) throw error;
        return Response.json({ ok: true });
      }
      const { data, error } = await clips().delete().eq("user_id", user.id).eq("document_id", b.id).eq("id", b.clip)
        .select("path").maybeSingle();
      if (error) throw error;
      if (data?.path) await storage.remove([data.path]);
      return Response.json({ ok: true });
    }
    const key = {
      user_id: user.id,
      document_id: b.id,
      page: b.action === "done" || b.action === "marks" ? 0 : b.page,
    };
    if (key.page > doc.pages + (doc.kind === "Handwritten" ? 0 : extraPdfPages)) return fail("Invalid page.");
    const marks = db.from("reader_marks");
    if (b.action === "marks") {
      const { data, error } = await marks.select("page,value")
        .eq("user_id", user.id).eq("document_id", b.id).gt("page", 0).order("page");
      if (error) throw error;
      return Response.json({ pages: data }, { headers: { "Cache-Control": "private, no-store" } });
    }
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
