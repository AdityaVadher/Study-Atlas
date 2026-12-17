#!/usr/bin/env node
// One-off production reset before the CA Final launch (approved by the owner on 17 December 2026).
// 1. Saves every row of the user and catalog tables to a JSON backup outside the repo.
// 2. Deletes the load-test accounts (and everything they own, by cascade).
// 3. Clears study data for the remaining accounts, keeping logins, profiles and Drive connections.
// 4. Deletes every course except CA Final, with its subjects, chapters and official cards.
//
// Usage: node --env-file=.env.local scripts/reset-study-data.mjs --backup <dir> [--test-domain studyatlas.online] [--confirm]
// Without --confirm it only writes the backup and prints what it would delete.

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";

import { createClient } from "@supabase/supabase-js";

const STUDY_TABLES = [
  ["reader_marks", "user_id"],
  ["notes_position", "user_id"],
  ["reader_documents", "owner_id"],
  ["annotations", "user_id"],
  ["qa_threads", "user_id"],
  ["card_reviews", "user_id"],
  ["card_progress", "user_id"],
  ["enrollments", "user_id"],
  ["study_cards", "owner_id"],
  ["pomodoro_sessions", "user_id"],
  ["Calender and tasks", "user_id"],
  ["lecture_notes", "user_id"],
  ["materials", "user_id"],
  ["folders", "user_id"],
  ["course_subjects", "user_id"],
  ["app_settings", "user_id"],
];
const BACKUP_ONLY = ["profiles", "courses", "catalog_subjects", "catalog_chapters", "analyses"];

async function all(db, table) {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from(table).select("*").range(from, from + 999);
    if (error) throw new Error(`${table}: ${error.message}`);
    rows.push(...data);
    if (data.length < 1000) return rows;
  }
}

async function main() {
  const { values } = parseArgs({
    options: { backup: { type: "string" }, "test-domain": { type: "string", default: "studyatlas.online" }, confirm: { type: "boolean" } },
  });
  if (!values.backup) throw new Error("Pass --backup <dir> (outside the repo).");
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SECRET_KEY, {
    auth: { persistSession: false },
  });

  const users = [];
  for (let page = 1; ; page += 1) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(error.message);
    users.push(...data.users);
    if (data.users.length < 200) break;
  }
  const testUsers = users.filter((u) => u.email?.toLowerCase().endsWith("@" + values["test-domain"]));
  const realUsers = users.filter((u) => !testUsers.includes(u));

  // Backup.
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const dir = join(values.backup, `study-atlas-backup-${stamp}`);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "users.json"), JSON.stringify(users.map(({ id, email, created_at, last_sign_in_at }) => ({ id, email, created_at, last_sign_in_at })), null, 1));
  const counts = {};
  for (const table of [...STUDY_TABLES.map(([t]) => t), ...BACKUP_ONLY]) {
    const rows = await all(db, table).catch((error) => {
      console.warn(`Skipped ${table}: ${error.message}`);
      return null;
    });
    if (!rows) continue;
    counts[table] = rows.length;
    writeFileSync(join(dir, `${table.replace(/\W+/g, "_")}.json`), JSON.stringify(rows));
  }
  const { data: files } = await db.storage.from("atlas-reader").list("", { limit: 1000 });
  console.log(`Backup written to ${dir}`);
  console.log(JSON.stringify(counts));
  console.log(`Would delete ${testUsers.length} test accounts and clear study data for ${realUsers.length} accounts. Reader storage folders: ${files?.length ?? 0}.`);
  if (!values.confirm) return console.log("Dry run. Re-run with --confirm to delete.");

  for (const user of testUsers) {
    const { error } = await db.auth.admin.deleteUser(user.id);
    if (error) throw new Error(`Delete ${user.id}: ${error.message}`);
  }
  const ids = realUsers.map((u) => u.id);
  for (const [table, column] of STUDY_TABLES) {
    const { error } = await db.from(table).delete().in(column, ids);
    if (error) throw new Error(`${table}: ${error.message}`);
  }
  for (const id of ids) {
    const { data } = await db.storage.from("atlas-reader").list(id, { limit: 1000 });
    if (data?.length) await db.storage.from("atlas-reader").remove(data.map((f) => `${id}/${f.name}`));
  }
  // Official cards first: deleting a course nulls their chapter, which the card check forbids.
  const { data: oldChapters, error: chapterError } = await db
    .from("catalog_chapters")
    .select("id,catalog_subjects!inner(courses!inner(slug))")
    .neq("catalog_subjects.courses.slug", "ca-final");
  if (chapterError) throw new Error(chapterError.message);
  for (let i = 0; i < oldChapters.length; i += 200) {
    const { error } = await db.from("study_cards").delete().is("owner_id", null).in("chapter_id", oldChapters.slice(i, i + 200).map((c) => c.id));
    if (error) throw new Error(error.message);
  }
  const { error: courseError } = await db.from("courses").delete().neq("slug", "ca-final");
  if (courseError) throw new Error(courseError.message);
  console.log(`Deleted ${testUsers.length} test accounts, cleared ${ids.length} accounts, removed sample courses.`);
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
