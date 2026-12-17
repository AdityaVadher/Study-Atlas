import { expect, test } from "@playwright/test";
import { fixtureURL } from "./notes-fixture.mjs";
import { mkdir } from "node:fs/promises";

const nav = page => page.getByRole("navigation", { name: "Primary navigation" });
const dock = page => page.getByRole("group", { name: "Switch subject" });
const more = page => nav(page).getByRole("button", { name: /^More destinations/ });
const pageLink = (page, name) => nav(page).getByRole("link", { name, exact: true });
const choose = (page, name) => dock(page).getByRole("button", { name: new RegExp("^" + name) });
const capture = async (page, name, fullPage = false) => {
  const dir = process.env.ATLAS_TOPBAR_CAPTURES;
  if (!dir) return;
  await mkdir(dir, { recursive: true });
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(async () => {
    const el = document.querySelector(".study-paper-surface");
    const source = el && getComputedStyle(el).getPropertyValue("--study-art").trim().match(/url\(["']?(.+?)["']?\)/)?.[1];
    if (source) { const im = new Image(); im.src = source; await im.decode(); }
  });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: dir + "/" + name + ".png", fullPage, animations: "disabled", style: "nextjs-portal {display:none !important;}" });
};

test.beforeEach(async ({ page, context, request, baseURL }) => {
  await request.post(fixtureURL + "/reset?subjectCanvas=1&reviewSubjects=1&resume=reader");
  await context.addCookies([{ name: "study_atlas_supabase_access", value: "student-fixture", url: baseURL }]);
  await page.addInitScript(() => localStorage.setItem("study-atlas-cookie-consent", "necessary"));
  await page.emulateMedia({ reducedMotion: "reduce" });
});

test("page navigation is horizontal above the workspace, with five tabs and four destinations under More", async ({ page }) => {
  await page.goto("/");
  for (const [width, height] of [[320,700], [390,844], [820,1180], [1280,900], [1440,900]]) {
    await page.setViewportSize({ width, height });
    const top = page.getByRole("banner");
    const [header, main] = await Promise.all([top.boundingBox(), page.getByRole("main").boundingBox()]);
    expect(header.y + header.height).toBeLessThanOrEqual(main.y + 1);
    expect(main.x).toBeLessThanOrEqual(48);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width + 1);
    await expect(nav(page).getByRole("link")).toHaveText(width < 640 ? ["Today", "Notes", "Focus", "Cards"] : ["Today", "Notes", "Calendar", "Focus", "Cards"]);
    for (const item of await nav(page).getByRole("link").all()) await expect(item).toBeInViewport({ ratio: 1 });
    await expect(dock(page)).toHaveCount(0);
    await more(page).click();
    for (const label of width < 640 ? ["Calendar","Library","Course Track","Analysis","Ask AI"] : ["Library","Course Track","Analysis","Ask AI"]) await expect(pageLink(page, label)).toBeInViewport({ ratio: 1 });
    if (width === 390) await capture(page, "05-more-phone");
    await page.keyboard.press("Escape");
    await expect(more(page)).toBeFocused();
    await expect(pageLink(page, "Library")).toBeHidden();
  }
  await page.getByRole("main").click({ position: { x: 10, y: 10 } });
  await capture(page, "01-today-desktop");
  await more(page).click();
  await pageLink(page, "Analysis").click();
  await expect(page).toHaveURL(/\/analysis$/);
  await expect(more(page)).toHaveAttribute("data-active", "true");
  await expect(dock(page)).toHaveCount(0);
  await pageLink(page, "Calendar").click();
  await expect(pageLink(page, "Calendar")).toHaveAttribute("aria-current", "page");
  await expect(dock(page)).toHaveCount(0);
});

test("bottom racks stay inside the three study pages; FR colours only the tool, not Calendar", async ({ page }) => {
  for (const [path, label, cap] of [
    ["/study/flashcards", "Cards", "02-cards-fr-desktop"],
    ["/study/notes", "Notes", "03-notes-fr-desktop"],
    ["/study/focus", "Focus", "04-focus-fr-desktop"],
  ]) {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(path);
    const surface = page.locator(".study-paper-surface").first();
    await expect(surface).toHaveAttribute("data-subject", "all");
    await expect(pageLink(page, label)).toHaveAttribute("aria-current", "page");
    await choose(page, "FR").click();
    await expect(surface).toHaveAttribute("data-subject", "fr");
    await expect(dock(page).getByRole("button")).toHaveCount(6);
    const bounds = await dock(page).boundingBox();
    const frame = await surface.boundingBox();
    expect(bounds.y).toBeGreaterThan(frame.y + frame.height / 2 - 20);
    expect(bounds.y + bounds.height).toBeLessThanOrEqual(frame.y + frame.height + 1);
    await capture(page, cap, label !== "Cards");
    if (label === "Notes") {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(path, { waitUntil: "networkidle" });
      await choose(page, "FR").click();
      await expect(surface).toHaveAttribute("data-subject", "fr");
      const detail = page.getByRole("button", { name: "Show details for Cash flow examples" });
      await detail.click();
      const sheet = page.getByRole("dialog", { name: "Document details" });
      await expect(sheet.getByRole("link", { name: "Open note", exact: true })).toBeInViewport();
      await sheet.getByRole("button", { name: "Close details" }).click();
      await expect(detail).toBeFocused();
      await capture(page, "06-notes-fr-phone", true);
    }
    if (page.viewportSize().width < 640) await more(page).click();
    await pageLink(page, "Calendar").click();
    await expect(dock(page)).toHaveCount(0);
    await expect(page.locator(".study-paper-surface")).toHaveCount(0);
  }
});

test("Quick Find, reader navigation, and an active timer work from the new top bar", async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.goto("/study/focus");
  await choose(page, "Audit").click();
  await page.getByRole("button", { name: "Start focus", exact: true }).click();
  await pageLink(page, "Notes").click();
  const timer = page.getByRole("complementary", { name: "Quick focus" });
  await expect(timer).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  const timerRect = await timer.boundingBox();
  const notesRect = await page.getByRole("main").boundingBox();
  expect(timerRect.y + timerRect.height).toBeLessThanOrEqual(notesRect.y);
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.keyboard.press("Control+k");
  const find = page.getByRole("searchbox", { name: "Search study materials" });
  await expect(find).toBeFocused();
  await find.fill("Audit sampling");
  const recent = page.getByRole("option", { name: /Audit sampling.*Page 2/ });
  await expect(recent).toBeVisible();
  await find.press("ArrowDown"); await find.press("Enter");
  await expect(page).toHaveURL(/\/study\/notes\/.+\?page=2/);
  await expect(nav(page)).toBeHidden();
  await expect(page.getByRole("link", { name: "Back to notes" })).toBeVisible();
  await page.getByRole("button", { name: "Study Atlas navigation" }).click();
  await expect(pageLink(page, "Focus")).toBeVisible();
  await pageLink(page, "Focus").click();
  await expect(page.getByRole("button", { name: "Pause", exact: true })).toBeVisible();
  await expect(page.locator(".study-focus-paper")).toHaveAttribute("data-subject", "audit");
  await page.keyboard.press("Alt+6");
  await expect(page).toHaveURL(/\/calendar$/);
});

test("study tools open from the work itself, not a second page bar", async ({ page }) => {
  test.slow();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  const button = name => page.getByRole("button", { name, exact: true });
  await page.goto("/");
  for (const [width, height] of [[1440,900], [820,1180], [390,844], [320,700]]) {
    await page.setViewportSize({ width, height });
    for (const label of ["Cards", "Notes", "Focus"]) {
      await pageLink(page, label).click();
      await expect(pageLink(page, label)).toHaveAttribute("aria-current", "page");
      await expect(nav(page)).toHaveCount(1);
      await expect(nav(page).locator("a[aria-current=page]")).toHaveCount(1);
      await expect(dock(page)).toHaveCount(1);
      await expect(dock(page).getByRole("button")).toHaveCount(6);
      await choose(page, "FR").click();
      await expect(choose(page, "FR")).toHaveAttribute("aria-pressed", "true");
      await expect(choose(page, "FR")).toHaveAccessibleDescription(/show all subjects/);
      await expect(button("Show all subjects")).toHaveCount(0);
      const main = page.getByRole("main");
      await expect(main.locator(".page-heading,.study-strip,.recall-strip,.folio-focus-header")).toHaveCount(0);
      // The old translucent toolbars were divs, invisible to a nav-landmark count.
      const topBars = await main.evaluate(root => Array.from(root.querySelectorAll("div,header,section"))
        .filter(el => {
          const box = el.getBoundingClientRect();
          return box.y < root.getBoundingClientRect().y + 130 && box.width >= root.clientWidth * .58 &&
            box.height > 32 && box.height < 116 && el.querySelector("button") &&
            getComputedStyle(el).backdropFilter !== "none";
        }).map(el => el.className));
      expect(topBars).toEqual([]);
      await capture(page, label + "-" + width);
      if (label === "Cards") {
        const options = button("Review options");
        await expect(options).toHaveAccessibleDescription(/Financial Reporting.*1 of 1/);
        await options.click();
        await expect(page.getByRole("dialog", { name: "Review options" })).toBeInViewport({ ratio: .99 });
        expect((await page.getByRole("dialog", { name: "Review options" }).boundingBox()).width).toBeLessThanOrEqual(440);
        await capture(page, "Options-" + width);
        await button("Tag or edit this card").click();
        await expect(page.getByRole("dialog", { name: "Card details" })).toBeVisible();
        await button("Close").click();
        await expect(page.locator("#study-question")).toContainText("recoverable amount");
      } else if (label === "Notes") {
        const files = page.getByRole("region", { name: "Notes and folders" });
        await expect(files.getByRole("searchbox")).toBeInViewport({ ratio: .99 });
        await files.getByRole("button", { name: "Add Note" }).click();
        await expect(page.getByRole("textbox", { name: "New note title" })).toBeInViewport({ ratio: .99 });
        await button("Upload PDF").click();
        const upload = files.locator(".note-menu");
        expect(await upload.evaluate(el => getComputedStyle(el).backgroundColor)).toMatch(/^rgb\(/);
        await expect(upload).toBeInViewport({ ratio: .99 });
        await capture(page, "Add-" + width);
        await button("Add Note").click();
        await button("New folder").click();
        await expect(page.getByRole("textbox", { name: "Folder name" })).toBeFocused();
        await button("Cancel").click();
      } else {
        const expand = await button("Full focus").boundingBox();
        const start = await button("Start focus").boundingBox();
        expect(Math.abs(expand.y - start.y)).toBeLessThan(10);
        await button("Full focus").click();
        await expect(page.getByRole("dialog", { name: "Full focus" })).toBeVisible();
        await expect(page.getByRole("timer")).toBeInViewport({ ratio: .99 });
        await page.keyboard.press("Escape");
      }
      await choose(page, "FR").click();
      await expect(dock(page).getByRole("button", { pressed: true })).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width + 1);
    }
  }
  expect(errors).toEqual([]);
});

test("the selected note stays on the paper and only its details control has a fill", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto("/study/notes");
  await choose(page, "FR").click();
  const details = title => page.getByRole("button", { name: "Show details for " + title, exact: true });
  const initial = details("Cash flow examples");
  const next = details("Lease accounting");
  const row = button => button.locator("..");
  const panel = page.getByRole("complementary", { name: "Document details" });
  await expect(initial).toHaveAttribute("aria-pressed", "true");
  await expect(panel.getByRole("heading", { name: "Cash flow examples" })).toBeVisible();
  await expect(row(initial)).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(row(initial)).toHaveCSS("box-shadow", "none");
  await expect.poll(() => initial.evaluate(el => getComputedStyle(el, "::before").borderRadius)).toBe("50%");
  await initial.hover();
  await expect(row(initial)).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  const priorBox = await row(next).boundingBox();
  await next.press("Enter");
  await expect(next).toHaveAttribute("aria-pressed", "true");
  await expect(initial).toHaveAttribute("aria-pressed", "false");
  await expect(panel.getByRole("heading", { name: "Lease accounting" })).toBeVisible();
  await expect(row(next)).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  expect((await row(next).boundingBox()).height).toBe(priorBox.height);
  await expect.poll(() => initial.evaluate(el => getComputedStyle(el, "::before").content)).toBe("none");
});
