import { expect, test } from "@playwright/test";
import { fixtureURL } from "./notes-fixture.mjs";
import { mkdir } from "node:fs/promises";

const signIn = (context, baseURL) => context.addCookies([
  { name: "study_atlas_supabase_access", value: "student-fixture", url: baseURL },
]);
const subjectRack = page => page.getByRole("group", { name: "Switch subject" });
const subject = (page, name) => subjectRack(page).getByRole("button", { name: new RegExp("^" + name) });
const clear = page => subjectRack(page).getByRole("button", { pressed: true });
const canvas = page => page.locator("#atlas-main .study-paper-surface").first();
const viewportPaper = (page, target = ".atlas-desk") => page.locator(target).evaluate(el => {
  const paper = getComputedStyle(el, "::before");
  return {
    fill: paper.backgroundColor, image: paper.backgroundImage, position: paper.position,
    insets: [paper.top, paper.right, paper.bottom, paper.left],
    width: parseFloat(paper.width), pageWidth: document.documentElement.clientWidth,
    height: parseFloat(paper.height), pageHeight: window.innerHeight
  };
});
async function expectViewportPaper(page, fill, art = "book-open", target) {
  await expect.poll(async () => {
    const p = await viewportPaper(page, target);
    return [p.fill, p.image.includes(art + ".webp"), p.position, ...p.insets, p.width >= p.pageWidth, p.height >= p.pageHeight];
  }).toEqual([fill, true, "fixed", "0px", "0px", "0px", "0px", true, true]);
}

async function capture(page, name) {
  const dir = process.env.ATLAS_SUBJECT_CAPTURES;
  if (!dir) return;
  await mkdir(dir, { recursive: true });
  await page.evaluate(() => document.fonts.ready);
  await canvas(page).evaluate(async el => {
    const source = getComputedStyle(el).getPropertyValue("--study-art").trim();
    const file = source.match(/url\(["']?(.+?)["']?\)/)?.[1];
    if (file) { const img = new Image(); img.src = file; await img.decode(); }
  });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: dir + "/" + name + ".png", fullPage: true, animations: "disabled",
    style: "nextjs-portal {display:none !important;}" });
}

test.beforeEach(async ({ page, context, request, baseURL }) => {
  await request.post(fixtureURL + "/reset?subjectCanvas=1&reviewSubjects=1&resume=reader");
  await signIn(context, baseURL);
  await page.addInitScript(() => localStorage.setItem("study-atlas-cookie-consent", "necessary"));
});

test("Flashcards opens neutral, then subject art and the real queue change together", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/study/flashcards");
  await expect(canvas(page)).toHaveAttribute("data-subject", "all");
  await expect(subjectRack(page).getByRole("button", { pressed: true })).toHaveCount(0);
  await expectViewportPaper(page, "rgb(238, 240, 250)");
  await capture(page, "01-flashcards-neutral");
  await subject(page, "FR").click();
  await expectViewportPaper(page, "rgb(204, 221, 255)");
  await expect(canvas(page)).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(page.locator("#study-question")).toContainText("recoverable amount");
  await capture(page, "02-flashcards-fr");
  await subject(page, "Audit").click();
  await expectViewportPaper(page, "rgb(238, 219, 253)", "magnifying-glass");
  await expect(page.locator("#study-question")).toContainText("test of controls");
  await clear(page).click();
  await expect(canvas(page)).toHaveAttribute("data-subject", "all");
  await expectViewportPaper(page, "rgb(238, 240, 250)");
});

test("Notes uses actual material/folder labels; untagged notes stay visible in All", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/study/notes");
  await expect(canvas(page)).toHaveAttribute("data-subject", "all");
  await expect(page.getByRole("link", { name: "Valuation formulas", exact: true })).toBeVisible();
  await capture(page, "03-notes-neutral");
  await subject(page, "FR").click();
  await expect(canvas(page)).toHaveAttribute("data-subject", "fr");
  await expect(page.getByRole("link", { name: "Lease accounting", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Cash flow examples", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Audit sampling", exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Valuation formulas", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Preview page 1" }).click();
  await expect(page.getByRole("img", { name: "PDF preview, page 1" })).toBeVisible();
  await capture(page, "04-notes-fr");
  await subject(page, "Audit").click();
  await expect(canvas(page)).toHaveAttribute("data-subject", "audit");
  await expect(page.getByRole("link", { name: "Audit sampling", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Lease accounting", exact: true })).toHaveCount(0);
  await page.getByRole("link", { name: "Audit sampling", exact: true }).click();
  await expect(page).toHaveURL(/\?page=2&subject=audit$/);
  await expect(page.locator(".note-studio")).toHaveAttribute("data-note-subject", "audit");
  await expectViewportPaper(page, "rgb(238, 219, 253)", "magnifying-glass", ".note-studio");
  await expect(subjectRack(page)).toHaveCount(0);
  await page.getByRole("link", { name: "Back to notes", exact: true }).click();
  await expect(canvas(page)).toHaveAttribute("data-subject", "audit");
  await clear(page).click();
  await expect(canvas(page)).toHaveAttribute("data-subject", "all");
  await expect(page.getByRole("link", { name: "Valuation formulas", exact: true })).toBeVisible();
});

test("Focus scopes the task picker and leaves a running or paused clock on its task", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/study/focus");
  await expect(canvas(page)).toHaveAttribute("data-subject", "all");
  await capture(page, "05-focus-neutral");
  await subject(page, "FR").click();
  await expect(page.getByRole("heading", { name: "Financial Reporting", exact: true })).toBeVisible();
  await expectViewportPaper(page, "rgb(204, 221, 255)");
  await expect(canvas(page)).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await capture(page, "06-focus-fr");
  await page.getByRole("button", { name: "Change task" }).click();
  await expect(page.getByRole("button", { name: /FR: finish/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Audit: review/ })).toHaveCount(0);
  await page.getByRole("button", { name: /FR: finish/ }).click();
  await subject(page, "Audit").click();
  await expect(page.getByRole("heading", { name: /^Advanced Auditing/ })).toBeVisible();
  await page.getByRole("button", { name: "Change task" }).click();
  await expect(page.getByRole("button", { name: /Audit: review/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /FR: finish/ })).toHaveCount(0);
  await subject(page, "FR").click();
  await expect(page.getByRole("heading", { name: /FR: finish/ })).toBeVisible();
  await page.getByRole("button", { name: "Start focus", exact: true }).click();
  await expect(subject(page, "Audit")).toBeDisabled();
  await page.reload();
  await expect(canvas(page)).toHaveAttribute("data-subject", "fr");
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  await expect(subject(page, "Audit")).toBeDisabled();
  await expect(page.getByRole("heading", { name: /FR: finish/ })).toBeVisible();
  await page.getByRole("button", { name: "End session" }).click();
  await page.getByRole("button", { name: "End without saving" }).click();
  await expect(subject(page, "Audit")).toBeEnabled();
  await expect(canvas(page)).toHaveAttribute("data-subject", "all");
});

test("other pages have no subject panel; three study pages fit a narrow phone", async ({ page }) => {
  for (const path of ["/", "/calendar", "/study/files", "/analysis", "/course-track"]) {
    await page.goto(path);
    await expect(subjectRack(page)).toHaveCount(0);
    await expect(canvas(page)).toHaveCount(0);
    await expectViewportPaper(page, "rgb(238, 240, 250)");
  }
  await page.setViewportSize({ width: 320, height: 700 });
  for (const path of ["/study/flashcards", "/study/focus", "/study/notes"]) {
    await page.goto(path);
    await expect(subjectRack(page)).toBeVisible();
    await expect(subjectRack(page).getByRole("button")).toHaveCount(6);
    expect(await subjectRack(page).evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(321);
    await subject(page, "FR").click();
    await expect(canvas(page)).toHaveAttribute("data-subject", "fr");
    await expectViewportPaper(page, "rgb(204, 221, 255)");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(321);
    if (path.endsWith("/notes")) await capture(page, "07-notes-phone");
  }
});
