import { expect, test } from "@playwright/test";
import { fixtureURL, pdfId } from "./notes-fixture.mjs";

const capture = process.env.ATLAS_READER_CAPTURE;
async function open(page, request, context, baseURL) {
  await request.post(fixtureURL + "/reset");
  await context.addCookies([{ name: "study_atlas_supabase_access", value: "student-fixture", url: baseURL }]);
  await page.addInitScript(() => localStorage.setItem("study-atlas-cookie-consent", "necessary"));
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto("/study/notes/" + pdfId, { waitUntil: "domcontentloaded" });
  const reader = page.locator("[data-reader-mode]");
  await expect(reader.getByRole("status")).toHaveText("Saved", { timeout: 30_000 });
  return reader;
}

test("scroll layouts show every page and the editable page follows the scroll", async ({ page, request, context, baseURL }) => {
  const reader = await open(page, request, context, baseURL);
  const layout = {
    selectOption: async (name) => {
      await reader.getByRole("button", { name: "View options" }).click();
      await reader.getByRole("group", { name: "View options" }).getByRole("button", { name: { page: "One page", spread: "Two pages", vertical: "Vertical scroll", horizontal: "Horizontal scroll" }[name], exact: true }).click();
    },
  };
  await layout.selectOption("vertical");
  await expect(reader.locator("[data-page]")).toHaveCount(2);
  await expect(reader.locator("[data-active-page]")).toHaveAttribute("data-page", "1");
  await reader.locator(".reader-viewport").evaluate((view) => view.scrollTo(0, view.scrollHeight));
  await expect(reader.getByLabel("Page", { exact: true })).toHaveValue("2");
  await expect(reader.locator("[data-active-page]")).toHaveAttribute("data-page", "2");
  if (capture) await page.screenshot({ path: capture + "/layout-vertical.png" });

  await layout.selectOption("spread");
  const slots = reader.locator(".reader-spread .reader-slot");
  await expect(slots).toHaveCount(2);
  const [left, right] = await Promise.all([slots.nth(0).boundingBox(), slots.nth(1).boundingBox()]);
  expect(Math.abs(left.y - right.y)).toBeLessThan(2);
  expect(right.x).toBeGreaterThan(left.x + left.width - 1);
  if (capture) await page.screenshot({ path: capture + "/layout-spread.png" });

  await layout.selectOption("horizontal");
  const row = await reader.locator("[data-page]").evaluateAll((els) => els.map((el) => el.getBoundingClientRect().x));
  expect(row[1]).toBeGreaterThan(row[0]);
  if (capture) await page.screenshot({ path: capture + "/layout-horizontal.png" });
  await layout.selectOption("page");
  await expect(reader.locator("[data-page]")).toHaveCount(0);
});

test("focus mode blends the chrome away and Escape restores it", async ({ page, request, context, baseURL }) => {
  const reader = await open(page, request, context, baseURL);
  await expect(page.locator(".note-strip")).toBeVisible();
  await reader.getByRole("button", { name: "View options" }).click();
  await reader.getByRole("button", { name: /Focus mode/ }).click();
  await expect(page.locator(".note-strip")).toBeHidden();
  const [studio, tools] = await Promise.all([
    page.locator(".note-studio").evaluate((el) => getComputedStyle(el).backgroundColor),
    reader.locator(".note-tools").evaluate((el) => getComputedStyle(el).backgroundColor),
  ]);
  expect(tools).toBe(studio);
  if (capture) await page.screenshot({ path: capture + "/focus.png" });
  await page.keyboard.press("Escape");
  await expect(page.locator(".note-strip")).toBeVisible();
});

test("a clipped rectangle drops into the side note and links both ways", async ({ page, request, context, baseURL }) => {
  const reader = await open(page, request, context, baseURL);
  await reader.getByRole("button", { name: "Note", exact: true }).click();
  const note = page.getByRole("complementary", { name: "Side note" });
  await expect(note).toBeVisible();
  await note.getByRole("button", { name: "Move note to the left" }).click();
  const [noteBox, sheetBox] = await Promise.all([note.boundingBox(), reader.locator("canvas + svg").boundingBox()]);
  expect(noteBox.x).toBeLessThan(sheetBox.x);
  await note.getByRole("button", { name: "Move note to the right" }).click();

  await reader.getByRole("button", { name: "Clip", exact: true }).click();
  const sheet = await reader.locator("canvas + svg").boundingBox();
  await page.mouse.move(sheet.x + 40, sheet.y + 40);
  await page.mouse.down();
  await page.mouse.move(sheet.x + 220, sheet.y + 160, { steps: 5 });
  await page.mouse.up();
  const clip = reader.getByRole("button", { name: "Drag this clip into the side note" });
  await expect(clip).toBeVisible();
  if (capture) await page.screenshot({ path: capture + "/clip-selected.png" });
  const from = await clip.boundingBox();
  const to = await note.locator(".side-note-body").boundingBox();
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + 40, { steps: 8 });
  await page.mouse.up();
  const image = note.getByRole("img", { name: "Clip from page 1" });
  await expect(image).toBeVisible();
  await expect(clip).toHaveCount(0);
  const link = reader.getByRole("button", { name: /Open the note linked/ });
  await expect(link).toBeVisible();
  if (capture) await page.screenshot({ path: capture + "/clip-in-note.png" });

  await reader.getByLabel("Page", { exact: true }).selectOption("2");
  await expect(reader.getByLabel("Page", { exact: true })).toHaveValue("2");
  await note.getByRole("button", { name: "Page 1 ↗" }).click();
  await expect(reader.getByLabel("Page", { exact: true })).toHaveValue("1");
  await expect(reader.locator(".reader-flash")).toHaveCount(1);

  await note.getByRole("button", { name: "Collapse note" }).click();
  await reader.getByRole("button", { name: /Open the note linked/ }).click();
  await expect(note.getByRole("img", { name: "Clip from page 1" })).toBeVisible();

  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.getByRole("complementary", { name: "Side note" }).getByRole("img", { name: "Clip from page 1" })).toBeVisible({ timeout: 30_000 });
});

test("a side note syncs to the account, lists beside its PDF and the handwritten filter hides PDFs", async ({ page, request, context, baseURL }) => {
  const reader = await open(page, request, context, baseURL);
  await reader.getByRole("button", { name: "Note", exact: true }).click();
  const note = page.getByRole("complementary", { name: "Side note" });
  await note.getByRole("textbox", { name: "Note text" }).fill("SQC 1 covers firm-wide quality control.");
  await expect(note.getByRole("status")).toHaveText("Synced");
  // A fresh browser profile has no device copy, so this proves the account copy.
  await context.clearCookies();
  await page.evaluate(() => new Promise((done) => { const r = indexedDB.deleteDatabase("study-atlas-side-notes"); r.onsuccess = r.onerror = r.onblocked = done; }));
  await context.addCookies([{ name: "study_atlas_supabase_access", value: "student-fixture", url: baseURL }]);
  await page.goto("/study/notes", { waitUntil: "domcontentloaded" });
  const listed = page.locator(".folio-note-results").getByRole("link", { name: "Existing PDF" });
  await expect(listed).toHaveCount(2);
  await expect(page.locator(".folio-note-results a[href*='note=open']")).toContainText("Side note");
  const filter = page.getByRole("group", { name: "Notes filter" }).getByRole("button", { name: "Handwritten only" });
  await filter.click();
  await expect(filter).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".folio-note-results").getByRole("link", { name: "Existing PDF" })).toHaveCount(0);
  await filter.click();
  await page.locator(".folio-note-results a[href*='note=open']").first().click();
  await expect(page.getByRole("complementary", { name: "Side note" }).getByRole("textbox", { name: "Note text" }))
    .toHaveValue("SQC 1 covers firm-wide quality control.", { timeout: 30_000 });
});
