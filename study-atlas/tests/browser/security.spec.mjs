import { test, expect } from "@playwright/test";

test("signed-out users see the account screen for private notes", async ({ page }) => {
  await page.goto("/study/notes");
  await expect(page).toHaveURL(/\/account$/);
  await expect(page.locator('input[type="email"]')).toBeVisible();
});

test("reader and deck import require a session before processing input", async ({ request }) => {
  const reader = await request.post("/api/reader", { data: { action: "load" } });
  expect(reader.status()).toBe(401);
  const admin = await request.post("/api/admin/decks", { data: {} });
  expect(admin.status()).toBe(403);
});
