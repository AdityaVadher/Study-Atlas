import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/public-preview",
  reporter: "list",
  workers: 1,
  use: { baseURL: "http://127.0.0.1:3290", channel: process.env.ATLAS_BROWSER || "chrome" },
  webServer: {
    command: "npm run dev -- --hostname 127.0.0.1 --port 3290",
    url: "http://127.0.0.1:3290/folio-preview",
    reuseExistingServer: false,
    env: { VERCEL_ENV: "preview", VERCEL_GIT_COMMIT_REF: "codex/atlas-folio",
      NEXT_PUBLIC_SUPABASE_URL: "", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "", SUPABASE_SERVICE_ROLE_KEY: "" },
    timeout: 120_000,
  },
});
