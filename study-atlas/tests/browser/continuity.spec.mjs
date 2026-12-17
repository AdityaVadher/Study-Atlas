import { expect, test } from "@playwright/test";
import { fixtureURL, guideId, legacyId, pdfId, samplePdf } from "./notes-fixture.mjs";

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
  await page.getByRole("button", { name: /Show details for Notes/ }).click();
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

test("Library keeps exam PDFs and extracted study materials separate on small screens", async ({ request, page }) => {
  await request.post(fixtureURL + "/reset");
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto("/study/files");
  await page.getByRole("button", { name: "Necessary only" }).click();
  await page.getByText("Add exam paper PDF", { exact: true }).click();
  await page.getByText("Add material", { exact: true }).click();
  await expect(page.getByLabel("Document type")).toHaveValue("Past paper");
  await expect(page.getByLabel("Material type")).toHaveValue("textbook");
  await expect(page.getByLabel("Paste material text")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.getByLabel("PDF file").setInputFiles({ name: "Exam.pdf", mimeType: "application/pdf", buffer: samplePdf() });
  await page.getByRole("button", { name: "Add PDF", exact: true }).click();
  await expect(page.getByText("Added to Exam papers.")).toBeVisible();
  await expect(page.getByRole("region", { name: /Exam papers 1/ })).toContainText("Exam.pdf");
  await expect(page.getByText(/linked cards earn/)).toHaveCount(0);
  await page.goto("/study/files?search=Existing%20PDF");
  await expect(page.getByRole("heading", { name: "Notes 1" })).toBeVisible();
  await expect(page.getByText(/linked cards earn|No exam papers|No study materials/)).toHaveCount(0);
  await page.goto("/study/files?search=Existing%20notebook");
  await expect(page.getByRole("heading", { name: "Study materials 1" })).toBeVisible();
  await expect(page.getByText(/No matching PDFs|No exam papers/)).toHaveCount(0);
  await page.goto("/study/files?search=not-here");
  await expect(page.getByText(/No results for/)).toHaveCount(1);
  await page.getByRole("link", { name: "Clear search" }).click();
  await expect(page.locator("#add-paper")).toBeVisible();
});

test("Paper question links, device bookmark and search return stay intact on tablet", async ({ request, page }) => {
  await request.post(fixtureURL + "/reset?resume=paper");
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.goto("/study/files?search=Q1");
  await page.getByRole("button", { name: "Necessary only" }).click();
  await expect(page.getByText(/linked cards earn/)).toBeVisible();
  await page.getByText("Question index").click();
  await page.getByRole("link", { name: /Q1\(a\)/ }).click();
  await expect(page.getByLabel("Page", { exact: true })).toHaveValue("2");
  await expect(page.locator("[data-ink-busy]").getByRole("status")).toHaveText("Saved");
  const bookmark = page.getByRole("button", { name: "Bookmark page" });
  await bookmark.click();
  await expect(bookmark).toHaveAttribute("aria-pressed", "true");
  await expect(bookmark).toHaveAccessibleDescription(/only on this device/);
  await page.getByRole("link", { name: "Back to results" }).click();
  await expect(page).toHaveURL(/study\/files\?search=Q1$/);
  await page.goto("/study/files/" + pdfId + "?page=999&question=missing");
  await expect(page.getByLabel("Page", { exact: true })).toHaveValue("1");
  await expect(page.getByRole("link", { name: "Back to Library" })).toHaveAttribute("href", "/study/files");
});
