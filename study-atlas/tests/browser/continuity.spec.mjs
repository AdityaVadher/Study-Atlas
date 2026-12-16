import { expect, test } from "@playwright/test";
import { fixtureURL, guideId, legacyId, pdfId } from "./notes-fixture.mjs";

test.beforeEach(async ({ context, baseURL }) => {
  await context.addCookies([{ name: "study_atlas_supabase_access", value: "student-fixture", url: baseURL }]);
});

test("Home and Notes resume the same accessible page, including narrow screens", async ({ request, page }) => {
  await request.post(fixtureURL + "/reset?resume=long&cards=1");
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto("/");
  await page.getByRole("button", { name: "Necessary only" }).click();
  const actions = page.getByRole("region", { name: "Study actions" }).getByRole("link");
  await expect(actions).toHaveCount(2);
  await expect(actions.first()).toHaveText(/Continue studyingNotes.*Page 2/);
  await expect(actions.last()).toHaveText(/Review 1 card/);
  const url = "/study/notes/" + pdfId + "?page=2";
  await expect(actions.first()).toHaveAttribute("href", url);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.goto("/study/notes");
  const resume = page.getByRole("link", { name: /Continue.*Notes.*Page 2/ });
  await expect(resume).toHaveAttribute("href", url);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.setViewportSize({ width: 820, height: 1180 });
  await resume.click();
  await expect(page).toHaveURL(url);
  await expect(page.locator("[data-ink-busy]").getByRole("status")).toHaveText("Saved");
});

test("Home ignores stale, foreign, invalid or non-note positions", async ({ request, page }) => {
  for (const state of ["", "deleted", "foreign", "paper", "wrong-user", "reader&page=0", "reader&page=3", "reader&page=1.5"]) {
    await request.post(fixtureURL + "/reset?resume=" + state);
    await page.goto("/");
    await expect(page.getByRole("region", { name: "Study actions" }).getByRole("link")).toHaveText(/Open notes/);
    await expect(page.getByText("Existing PDF")).toHaveCount(0);
  }
  await request.post(fixtureURL + "/reset?cards=1");
  await page.goto("/");
  await expect(page.getByRole("region", { name: "Study actions" }).getByRole("link")).toHaveText(/Review 1 card/);
});

test("Home reopens existing notebooks and files without fabricated page numbers", async ({ request, page }) => {
  for (const [type, id] of [["guide", guideId], ["file", legacyId]]) {
    await request.post(fixtureURL + "/reset?resume=" + type);
    await page.goto("/");
    const action = page.getByRole("region", { name: "Study actions" }).getByRole("link");
    await expect(action).toHaveAttribute("href", "/study/notes/existing/" + type + "/" + id);
    await expect(action).not.toContainText("Page");
  }
});

test("Home shows an active focus session once and before reading", async ({ request, page }) => {
  await request.post(fixtureURL + "/reset?resume=reader&cards=1");
  await page.goto("/study/focus");
  await page.getByRole("button", { name: "Necessary only" }).click();
  await page.getByRole("button", { name: "Start focus", exact: true }).click();
  await expect(page.getByRole("button", { name: "Pause", exact: true })).toBeVisible();
  await page.goto("/");
  const actions = page.getByRole("region", { name: "Study actions" }).getByRole("link");
  await expect(actions.first()).toHaveAttribute("href", "/study/focus");
  await expect(actions.first()).toContainText("remaining");
  await expect(actions.nth(1)).toContainText("Continue studying");
  await expect(actions.last()).toContainText("Review 1 card");
  await expect(page.getByRole("complementary", { name: "Quick focus" })).toHaveCount(0);
});
