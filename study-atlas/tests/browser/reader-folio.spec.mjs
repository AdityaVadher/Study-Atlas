import { expect, test } from "@playwright/test";
import { fixtureURL, pdfId } from "./notes-fixture.mjs";

test("read without marking the PDF, then jump back and resume markup", async ({ page, request, context, baseURL }) => {
  await request.post(fixtureURL + "/reset");
  await context.addCookies([{ name: "study_atlas_supabase_access", value: "student-fixture", url: baseURL }]);
  await page.addInitScript(() => localStorage.setItem("study-atlas-cookie-consent", "necessary"));
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto("/study/notes/" + pdfId, {waitUntil: "domcontentloaded"});
  const reader = page.locator("[data-reader-mode]");
  const pagePicker = reader.getByLabel("Page", { exact: true });
  await expect(reader.getByRole("status")).toHaveText("Saved", { timeout: 30_000 });
  if (process.env.ATLAS_READER_CAPTURE) {
    await page.screenshot({ path: process.env.ATLAS_READER_CAPTURE + "/reader-markup.png", style: "nextjs-portal {display:none}" });
  }
  await reader.getByRole("button", { name: "Enter reading mode" }).click();
  await expect(reader.getByRole("button", { name: "Pen", exact: true })).toHaveCount(0);
  await expect(reader.locator("canvas + svg")).toHaveCSS("touch-action", "auto");
  const strokes = reader.locator("polyline[points]:not([points=''])");
  const originalPoints = await strokes.evaluateAll((lines) => lines.map((line) => line.getAttribute("points")));
  const paper = await reader.locator("canvas + svg").boundingBox();
  await page.mouse.move(paper.x + 30, paper.y + 30);
  await page.mouse.down();
  await page.mouse.move(paper.x + 70, paper.y + 50);
  await page.mouse.up();
  expect(await strokes.evaluateAll((lines) => lines.map((line) => line.getAttribute("points")))).toEqual(originalPoints);
  if (process.env.ATLAS_READER_CAPTURE) {
    await page.screenshot({ path: process.env.ATLAS_READER_CAPTURE + "/reader-focus.png", style: "nextjs-portal {display:none}" });
  }
  await pagePicker.selectOption("2");
  await expect(pagePicker).toHaveValue("2");
  await reader.getByRole("button", { name: "Return to page 1" }).click();
  await expect(pagePicker).toHaveValue("1");
  await reader.getByRole("button", { name: "Show markup tools" }).click();
  await expect(reader.getByRole("button", { name: "Pen", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(reader.locator("canvas + svg")).toHaveCSS("touch-action", "none");
});
