#!/usr/bin/env node
// Hosts ICAI study-material chapter PDFs for papers whose cards carry no page citations (AFM, DT,
// IDT) as published reader documents, and links every card in the chapter to its first page.
//
// Usage:
//   node --env-file=.env.local scripts/host-chapter-modules.mjs \
//     --manifest sm_manifest.json --data <artifact data dir> --dir <download dir> --owner <admin email>
// The manifest maps p2/p4/p5 to [url, "Chapter N: Title"] pairs. Downloads are cached in --dir.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";

import { createClient } from "@supabase/supabase-js";

import { stableId } from "./import-ca-final.mjs";

/** Paper key in the manifest, subject code, and chapter number offset per ICAI module. */
const PAPERS = [
  { key: "p2", code: "AFM" },
  { key: "p4", code: "DT" },
  { key: "p5", code: "IDT", customsOffset: 24 }, // Customs module restarts at Chapter 1 = app chapter 25
];

/** App chapter number for a manifest entry, or null for initial pages, annexures and appendices. */
export function chapterNumber(paper, url, title) {
  const match = title.match(/^Chapter[\s-]*(\d+)/i);
  if (!match) return null;
  const n = Number(match[1]);
  return paper.customsOffset && /-m4-/.test(url) ? n + paper.customsOffset : n;
}

async function must(promise) {
  const { data, error } = await promise;
  if (error) throw new Error(error.message);
  return data;
}

async function main() {
  const { values } = parseArgs({
    options: { manifest: { type: "string" }, data: { type: "string" }, dir: { type: "string" }, owner: { type: "string" } },
  });
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SECRET_KEY, {
    auth: { persistSession: false },
  });
  const manifest = JSON.parse(readFileSync(values.manifest, "utf8"));
  mkdirSync(values.dir, { recursive: true });

  const { data: userPage, error } = await db.auth.admin.listUsers({ perPage: 200 });
  if (error) throw new Error(error.message);
  const owner = userPage.users.find((u) => u.email?.toLowerCase() === values.owner.toLowerCase());
  if (!owner) throw new Error(`No account for ${values.owner}.`);

  const course = await must(db.from("courses").select("id").eq("slug", "ca-final").single());
  const { PDFParse } = await import("pdf-parse");

  for (const paper of PAPERS) {
    const subject = await must(db.from("catalog_subjects").select("id").eq("course_id", course.id).eq("code", paper.code).single());
    const chapters = await must(db.from("catalog_chapters").select("id,number,title").eq("subject_id", subject.id));
    const byNumber = new Map(chapters.map((c) => [c.number, c]));
    let hosted = 0;
    for (const [url, title] of manifest[paper.key]) {
      const n = chapterNumber(paper, url, title);
      const chapter = n === null ? null : byNumber.get(String(n));
      if (!chapter) continue;
      const file = join(values.dir, url.split("/").pop());
      if (!existsSync(file)) {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
        writeFileSync(file, Buffer.from(await response.arrayBuffer()));
      }
      const bytes = readFileSync(file);
      if (!bytes.subarray(0, 5).toString().startsWith("%PDF-") || bytes.length > 52428800) throw new Error(`${file} is not a PDF under 50 MB.`);

      const id = stableId(`module:${paper.code}:${n}`);
      const { error: uploadError } = await db.storage.from("atlas-reader").upload(`${owner.id}/${id}.pdf`, bytes, { contentType: "application/pdf", upsert: true });
      if (uploadError) throw new Error(`${file}: ${uploadError.message}`);
      const parser = new PDFParse({ data: new Uint8Array(bytes) });
      let texts;
      try {
        texts = (await parser.getText()).pages.map((p) => p.text.replaceAll("\0", ""));
      } finally {
        await parser.destroy();
      }
      const cards = await must(db.from("study_cards").select("id").is("owner_id", null).eq("chapter_id", chapter.id));
      await must(
        db.from("reader_documents").upsert({
          id,
          owner_id: owner.id,
          title: `${paper.code} · Ch ${n} ${chapter.title}`,
          kind: "Module",
          published: true,
          pages: texts.length,
          page_text: texts,
          questions: cards.length ? [{ label: "Chapter start", page: 1, top: 0, cards: cards.map((c) => c.id) }] : [],
        }),
      );
      hosted += 1;
    }
    console.log(`${paper.code}: ${hosted} chapter PDFs hosted and linked.`);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
