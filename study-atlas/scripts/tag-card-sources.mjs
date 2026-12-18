#!/usr/bin/env node
// Sets study_cards.source_kind on the live CA Final cards without touching anything else on them.
// Usage: node --env-file=.env.local scripts/tag-card-sources.mjs --data <artifact data dir> [--write]

import { parseArgs } from "node:util";

import { createClient } from "@supabase/supabase-js";

import { buildDeck } from "./ca-final-deck.mjs";

const { values } = parseArgs({ options: { data: { type: "string" }, write: { type: "boolean" } } });
if (!values.data) throw new Error("Pass --data <dir>.");
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SECRET_KEY, {
  auth: { persistSession: false },
});

const deck = buildDeck(values.data);
for (const kind of ["textbook", "exam"]) {
  const keys = deck.filter((row) => row.sourceKind === kind).map((row) => row.cardKey);
  let matched = 0;
  for (let i = 0; i < keys.length; i += 150) {
    const batch = keys.slice(i, i + 150);
    const query = values.write
      ? db.from("study_cards").update({ source_kind: kind }).is("owner_id", null).in("external_key", batch).select("id")
      : db.from("study_cards").select("id").is("owner_id", null).in("external_key", batch);
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    matched += data.length;
  }
  console.log(`${kind}: ${keys.length} in the kit, ${matched} ${values.write ? "tagged" : "found live"}`);
}
