#!/usr/bin/env node
// Hosts every past paper, RTP and MTP that a question links to as a published reader document, and
// points each question at its hosted copy and, when its text can be found, the page it is on.
// Papers already hosted by import-ca-final.mjs (same official URL) are reused.
//
// Usage:
//   node --env-file=.env.local scripts/host-question-papers.mjs \
//     --data <artifact data dir> --export <export dir> --dir <download dir> --owner <admin email>

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";

import { createClient } from "@supabase/supabase-js";

import { caFinalSubjects } from "./ca-final-deck.mjs";
import { stableId } from "./import-ca-final.mjs";

const normalize = (text) => String(text ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "");

/** First page whose text contains a distinctive stretch of the question, or null. */
export function findPage(pageTexts, body) {
  const text = normalize(body);
  if (text.length < 24) return null;
  const pages = pageTexts.map(normalize);
  for (const start of [0, Math.floor(text.length / 3), Math.floor(text.length / 2)]) {
    const probe = text.slice(start, start + 40);
    if (probe.length < 24) continue;
    const index = pages.findIndex((page) => page.includes(probe));
    if (index >= 0) return index + 1;
  }
  return null;
}

export function paperKind(label) {
  if (/\bRTP\b/i.test(label)) return "RTP";
  if (/\bMTP\b/i.test(label)) return "MTP";
  return "Past paper";
}

async function must(promise) {
  const { data, error } = await promise;
  if (error) throw new Error(error.message);
  return data;
}

async function main() {
  const { values } = parseArgs({
    options: { data: { type: "string" }, export: { type: "string" }, dir: { type: "string" }, owner: { type: "string" } },
  });
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SECRET_KEY, {
    auth: { persistSession: false },
  });
  mkdirSync(values.dir, { recursive: true });
  const { data: userPage, error } = await db.auth.admin.listUsers({ perPage: 200 });
  if (error) throw new Error(error.message);
  const owner = userPage.users.find((u) => u.email?.toLowerCase() === values.owner.toLowerCase());
  if (!owner) throw new Error(`No account for ${values.owner}.`);

  // Already hosted export sources, by official URL.
  const hostedByUrl = new Map(
    readFileSync(join(values.export, "source_index.jsonl"), "utf8")
      .split("\n")
      .filter(Boolean)
      .map((line) => JSON.parse(line))
      .map((s) => [s.official_url, stableId("source:" + s.source_id)]),
  );

  // Every question with a paper URL, grouped by URL.
  const byUrl = new Map();
  for (const subject of caFinalSubjects) {
    const folder = join(values.data, subject.dir);
    const questions = JSON.parse(readFileSync(join(folder, "questions.json"), "utf8"));
    const mcqs = JSON.parse(readFileSync(join(folder, "mcqs.json"), "utf8"));
    const items = [
      ...questions.map((q) => ({ key: q.id, body: Array.isArray(q.text) ? q.text.join("\n") : q.text, url: q.url, src: q.src })),
      ...(mcqs.items ?? []).map((q) => ({ key: "mcq:" + q.id, body: (q.stem ?? []).join("\n"), url: q.url, src: q.src })),
    ];
    for (const item of items) {
      if (!item.url) continue;
      const entry = byUrl.get(item.url) ?? { code: subject.code, label: item.src ?? "", items: [] };
      entry.items.push(item);
      byUrl.set(item.url, entry);
    }
  }

  const { PDFParse } = await import("pdf-parse");
  let hosted = 0, reused = 0, located = 0, linked = 0;
  const failed = [];
  for (const [url, entry] of byUrl) {
    let id = hostedByUrl.get(url);
    let texts;
    if (id) {
      const doc = await must(db.from("reader_documents").select("page_text").eq("id", id).maybeSingle());
      if (!doc) id = undefined;
      else {
        texts = doc.page_text;
        reused += 1;
      }
    }
    if (!id) {
      const file = join(values.dir, decodeURIComponent(url.split("/").pop() || "paper.pdf").replace(/[^\w.-]+/g, "_"));
      if (!existsSync(file)) {
        const response = await fetch(url).catch((e) => ({ ok: false, status: e.message }));
        if (!response.ok) {
          failed.push(`${url} (${response.status})`);
          continue;
        }
        writeFileSync(file, Buffer.from(await response.arrayBuffer()));
      }
      const bytes = readFileSync(file);
      if (!bytes.subarray(0, 5).toString().startsWith("%PDF-") || bytes.length > 52428800) {
        failed.push(`${url} (not a PDF under 50 MB)`);
        continue;
      }
      id = stableId("paper:" + url);
      const { error: uploadError } = await db.storage.from("atlas-reader").upload(`${owner.id}/${id}.pdf`, bytes, { contentType: "application/pdf", upsert: true });
      if (uploadError) throw new Error(`${url}: ${uploadError.message}`);
      const parser = new PDFParse({ data: new Uint8Array(bytes) });
      try {
        texts = (await parser.getText()).pages.map((p) => p.text.replaceAll("\0", ""));
      } finally {
        await parser.destroy();
      }
      await must(
        db.from("reader_documents").upsert({
          id,
          owner_id: owner.id,
          title: `${entry.code} · ${entry.label || "Question paper"}`.trim(),
          kind: paperKind(entry.label),
          published: true,
          pages: texts.length,
          page_text: texts,
          questions: [],
        }),
      );
      hosted += 1;
    }

    // Link questions, grouped by page so each update is one call.
    const byPage = new Map();
    for (const item of entry.items) {
      const page = findPage(texts, item.body);
      if (page) located += 1;
      const keys = byPage.get(page) ?? [];
      keys.push(item.key);
      byPage.set(page, keys);
    }
    for (const [page, keys] of byPage) {
      for (let i = 0; i < keys.length; i += 150) {
        await must(db.from("exam_questions").update({ document_id: id, document_page: page }).in("external_key", keys.slice(i, i + 150)));
      }
      linked += keys.length;
    }
  }
  console.log(`Papers: ${hosted} hosted, ${reused} reused. Questions linked: ${linked}, with page found: ${located}.`);
  if (failed.length) console.log(`Not hosted (${failed.length}):\n${failed.join("\n")}`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
