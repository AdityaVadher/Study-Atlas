import { test } from "node:test";
import assert from "node:assert/strict";
import { isFolioPreview } from "../src/lib/folio-preview.ts";

test("the sample cannot run on production, any other branch or a connected database", () => {
  const keys = ["VERCEL_ENV", "VERCEL_GIT_COMMIT_REF", "NEXT_PUBLIC_SUPABASE_URL"];
  const original = Object.fromEntries(keys.map(key => [key, process.env[key]]));
  const set = (environment, ref, url) => {
    const values = [environment, ref, url];
    keys.forEach((key, index) => values[index] ? process.env[key] = values[index] : delete process.env[key]);
  };
  try {
    set("preview", "codex/atlas-folio", "");
    assert.equal(isFolioPreview(), true);
    set("production", "codex/atlas-folio", "");
    assert.equal(isFolioPreview(), false);
    set("preview", "main", "");
    assert.equal(isFolioPreview(), false);
    set("", "codex/atlas-folio", "");
    assert.equal(isFolioPreview(), false);
    set("preview", "codex/atlas-folio", "https://configured.invalid");
    assert.equal(isFolioPreview(), false);
  } finally {
    set(...keys.map(key => original[key]));
  }
});
