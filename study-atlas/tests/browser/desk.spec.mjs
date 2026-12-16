import { test, expect } from "@playwright/test";
import { fixtureURL } from "./notes-fixture.mjs";
import { mkdir } from "node:fs/promises";

const captures = process.env.ATLAS_EDITORIAL_CAPTURES;

test("Study Atlas keeps the page bar over the agenda and Notes index across viewports", async ({ page, context, request, baseURL }) => {
  await request.post(fixtureURL + "/reset?resume=reader&cards=1&course=1");
  await context.addCookies([{ name: "study_atlas_supabase_access", value: "student-fixture", url: baseURL }]);
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.addInitScript(() => localStorage.setItem("study-atlas-cookie-consent", "necessary"));
  if (captures) await mkdir(captures, { recursive: true });
  const capture = async (filename) => {
    if (captures) await page.screenshot({
      path: captures + "/" + filename + ".png",
      animations: "disabled",
      style: "nextjs-portal { display: none !important; }",
    });
  };
  const visit = async (path, heading) => {
    const response = await page.goto(path);
    expect(response.status()).toBe(200);
    if (heading) await expect(page.getByRole("heading", { name: heading, exact: true })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), path).toBeLessThanOrEqual(1);
  };

  await visit("/", "Today");
  for (const task of ["Review audit sampling", "Work through practice questions"]) {
    await page.getByRole("textbox", { name: "Study task" }).fill(task);
    await page.getByRole("button", { name: "Add task" }).click();
    await expect(page.getByRole("button", { name: "Focus on " + task })).toBeVisible();
  }
  await capture("1-study-atlas-home");
  const actions = page.getByRole("region", { name: "Study actions" });
  await actions.getByRole("link").first().focus();
  await page.keyboard.press("Tab");
  await expect(actions.getByRole("link", { name: /Review 1 card/ })).toBeFocused();
  await expect(page.getByText("Page 2", { exact: true })).toBeVisible();
  const bar = await page.getByRole("banner").boundingBox();
  const main = await page.getByRole("main").boundingBox();
  expect(bar.y + bar.height).toBeLessThanOrEqual(main.y + 1);
  await expect(page.getByRole("navigation", { name: "Primary navigation" }).getByRole("link", { name: "Today" })).toBeVisible();
  await visit("/study/notes", "Notes");
  await expect(page.getByRole("button", { name: "List view" })).toHaveAttribute("aria-pressed", "true");
  await capture("2-study-atlas-notes");
  await page.getByRole("link", { name: /Continue.*Existing PDF/ }).click();
  await expect(page).toHaveURL(/\/study\/notes\/.+\?page=2/);
  await expect(page.locator(".atlas-desk")).toHaveCount(0);

  await visit("/study/notes", "Notes");
  const filter = page.getByRole("searchbox", { name: "Filter all notes and folders" });
  await filter.fill("not found");
  await filter.press("Escape");
  await expect(filter).toBeFocused();
  await expect(filter).toHaveValue("");
  await filter.fill("Existing notebook");
  await expect(page.getByText("Press Enter to open")).toBeVisible();
  await filter.press("Enter");
  await expect(page).toHaveURL(/\/study\/notes\/existing\/guide\//);
  await visit("/study/flashcards", "Flashcards");
  await visit("/study/files", "Library");
  await visit("/analysis", "Analysis");
  await capture("4-study-atlas-analysis");
  await visit("/course-track", "Course Track");
  await visit("/calendar", "Calendar");
  await visit("/ai-studio/ask", "Ask AI");
  await visit("/account", "Settings");

  await page.setViewportSize({ width: 820, height: 1000 });
  await visit("/calendar", "Calendar");
  await expect(page.getByRole("banner")).not.toHaveCSS("position", "sticky");
  await capture("5-study-atlas-calendar-tablet");

  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => {
    localStorage.setItem("study-atlas-theme", "dark");
    localStorage.setItem("study-atlas-density", "compact");
  });
  await visit("/study/focus");
  await page.getByRole("button", { name: "Choose a task" }).click();
  await page.getByRole("button", { name: /^Review audit sampling/ }).click();
  await expect(page.getByRole("heading", { name: "Review audit sampling" })).toBeVisible();
  await capture("3-study-atlas-focus");
  await expect(page.getByRole("timer", { name: "Time remaining" })).toBeVisible();
  await visit("/", "Today");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator("html")).toHaveAttribute("data-density", "compact");
  await visit("/study/notes", "Notes");
  await visit("/study/flashcards", "Flashcards");

  // A 640 CSS-pixel viewport approximates the content width of 1280px at 200% zoom.
  await page.setViewportSize({ width: 640, height: 520 });
  await visit("/calendar", "Calendar");
  await visit("/study/files", "Library");
});

