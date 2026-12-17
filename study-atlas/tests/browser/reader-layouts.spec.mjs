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

test("a clipped rectangle drops onto the module's note page and links both ways", async ({ page, request, context, baseURL }) => {
  const reader = await open(page, request, context, baseURL);
  await reader.getByRole("button", { name: "Note", exact: true }).click();
  const note = page.getByRole("region", { name: "Note beside this module" });
  await expect(note.getByRole("textbox", { name: "Note name" })).toHaveValue("Existing PDF — notes", { timeout: 30_000 });
  const notePage = page.locator(".reader-note [data-note-page]");
  await expect(notePage).toBeVisible();
  await note.getByRole("button", { name: "Move note to the left" }).click();
  const [noteBox, sheetBox] = await Promise.all([notePage.boundingBox(), reader.locator("canvas + svg").boundingBox()]);
  expect(noteBox.x).toBeLessThan(sheetBox.x);
  await page.getByRole("button", { name: "Move note to the right" }).click();

  await reader.getByRole("button", { name: "Clip", exact: true }).click();
  const sheet = await reader.locator("canvas + svg").boundingBox();
  await page.mouse.move(sheet.x + 40, sheet.y + 40);
  await page.mouse.down();
  await page.mouse.move(sheet.x + 220, sheet.y + 160, { steps: 5 });
  await page.mouse.up();
  const clip = reader.getByRole("button", { name: "Drag this clip into the side note" });
  await expect(clip).toBeVisible();
  const from = await clip.boundingBox();
  const to = await notePage.boundingBox();
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + 120, { steps: 8 });
  await page.mouse.up();
  const image = note.getByRole("img", { name: "Clip from page 1" });
  await expect(image).toBeVisible();
  await expect(clip).toHaveCount(0);
  await expect(reader.getByRole("button", { name: /Open the note linked/ })).toBeVisible();
  if (capture) await page.screenshot({ path: capture + "/clip-in-note.png" });

  await reader.getByLabel("Page", { exact: true }).first().selectOption("2");
  await note.getByRole("button", { name: "Open the source, page 1" }).click();
  await expect(reader.getByLabel("Page", { exact: true }).first()).toHaveValue("1");
  await expect(reader.locator(".reader-flash")).toHaveCount(1);
  await reader.getByRole("button", { name: /Open the note linked/ }).click();
  await expect(note.locator(".reader-flash")).toHaveCount(1);

  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.getByRole("region", { name: "Note beside this module" }).getByRole("img", { name: "Clip from page 1" }))
    .toBeVisible({ timeout: 30_000 });
});

test("the module's note is a real note: shared pen, rename, tab, folder listing and handwritten filter", async ({ page, request, context, baseURL }) => {
  const reader = await open(page, request, context, baseURL);
  await reader.getByRole("button", { name: "Note", exact: true }).click();
  const note = page.getByRole("region", { name: "Note beside this module" });
  const name = note.getByRole("textbox", { name: "Note name" });
  await expect(name).toHaveValue("Existing PDF — notes", { timeout: 30_000 });
  // The module's toolbar drives the note: write with its pen on the note page.
  await reader.getByRole("button", { name: "Pen", exact: true }).click();
  const sheet = await page.locator(".reader-note [data-note-page] svg").first().boundingBox();
  await page.mouse.move(sheet.x + 60, sheet.y + 60);
  await page.mouse.down();
  await page.mouse.move(sheet.x + 160, sheet.y + 90, { steps: 6 });
  await page.mouse.up();
  await expect(note.getByRole("status").filter({ hasText: "Saved" })).toBeVisible({ timeout: 15_000 });

  await name.fill("Audit notes");
  await name.press("Enter");
  const tabs = page.getByRole("navigation", { name: "Open notes" });
  await expect(tabs.getByRole("link", { name: "Audit notes", exact: true })).toBeVisible({ timeout: 15_000 });

  await page.goto("/study/notes", { waitUntil: "domcontentloaded" });
  const results = page.locator(".folio-note-results");
  await expect(results.getByRole("link", { name: "Audit notes" })).toBeVisible();
  const filter = page.getByRole("group", { name: "Notes filter" }).getByRole("button", { name: "Handwritten only" });
  await filter.click();
  await expect(results.getByRole("link", { name: "Existing PDF" })).toHaveCount(0);
  await expect(results.getByRole("link", { name: "Audit notes" })).toBeVisible();
  await filter.click();
  await results.getByRole("link", { name: "Audit notes" }).click();
  await page.getByRole("button", { name: "Open another note" }).click();
  await page.getByRole("searchbox", { name: "Find a note" }).fill("Existing notebook");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/existing\/guide/);
  await expect(tabs.getByRole("link", { name: "Existing notebook", exact: true })).toBeVisible();
});

test("the module's note follows the PDF's scroll layout and keeps its paper style", async ({ page, request, context, baseURL }) => {
  const reader = await open(page, request, context, baseURL);
  await reader.getByRole("button", { name: "View options" }).click();
  await reader.getByRole("group", { name: "View options" }).getByRole("button", { name: "Vertical scroll", exact: true }).click();
  await reader.getByRole("button", { name: "Note", exact: true }).click();
  const note = page.locator(".reader-note");
  await expect(note.getByRole("textbox", { name: "Note name" })).toHaveValue("Existing PDF — notes", { timeout: 30_000 });
  await expect(note.locator(".reader-flow[data-flow='vertical']")).toBeVisible();
  await note.getByRole("button", { name: "Add page" }).click();
  await expect(note.locator("[data-page]")).toHaveCount(2);
  await note.getByLabel("Page background").selectOption("ruled");
  await expect(note.getByLabel("Page background")).toHaveValue("ruled");
  await expect(note.locator(".note-paper[data-background='ruled']").first()).toBeVisible();
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.locator(".reader-note").getByLabel("Page background")).toHaveValue("ruled", { timeout: 30_000 });
});
