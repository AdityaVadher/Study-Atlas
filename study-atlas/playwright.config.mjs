import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:3276";
export default defineConfig({
  testDir: "./tests/browser",
  workers: 1,
  reporter: "list",
  timeout: 60000,
  use: {
    baseURL,
    channel: process.env.ATLAS_BROWSER || "chrome",
    screenshot: "only-on-failure",
  },
  webServer: [{
    command: "node tests/browser/notes-fixture.mjs",
    url: "http://127.0.0.1:3277/reset",
    reuseExistingServer: false,
  }, {
    command: "npm run dev -- --hostname 127.0.0.1 --port 3276",
    url: baseURL + "/account",
    reuseExistingServer: false,
    env: {
      NEXT_PUBLIC_SITE_URL: baseURL,
      GOOGLE_SIGN_IN_ENABLED: "true",
      NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:3277",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "local-fixture-public-key",
      SUPABASE_SERVICE_ROLE_KEY: "local-fixture-service-key",
      SUPABASE_SECRET_KEY: "",
    },
    timeout: 120000,
  }],
});
