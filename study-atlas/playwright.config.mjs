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
  webServer: {
    command: "npm run dev -- --hostname 127.0.0.1 --port 3276",
    url: baseURL + "/account",
    reuseExistingServer: false,
    env: {
      NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "local-signed-out-check",
      SUPABASE_SERVICE_ROLE_KEY: "",
      SUPABASE_SECRET_KEY: "",
    },
    timeout: 120000,
  },
});
