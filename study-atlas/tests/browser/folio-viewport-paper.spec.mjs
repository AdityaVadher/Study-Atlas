import { expect, test } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { fixtureURL, pdfId } from "./notes-fixture.mjs";

const dir = process.env.ATLAS_VIEWPORT_CAPTURES;
const reference = process.env.ATLAS_VIEWPORT_REFERENCE;
const surface = page => page.locator("#atlas-main .study-paper-surface").first();
const rack = page => page.getByRole("group", { name: "Switch subject" });
const nav = page => page.getByRole("navigation", { name: "Primary navigation" });
const paper = page => page.locator(".atlas-desk").evaluate(el => {
  const layer = getComputedStyle(el, "::before");
  const bar = el.querySelector(".folio-top");
  const legal = el.querySelector(".atlas-footer");
  return {
    width: parseFloat(layer.width), viewportWidth: document.documentElement.clientWidth,
    left: layer.left, top: layer.top, right: layer.right, bottom: layer.bottom,
    fill: layer.backgroundColor, backing: getComputedStyle(el).backgroundColor,
    art: layer.backgroundImage, z: layer.zIndex, opacity: layer.opacity, filter: layer.filter,
    bar: getComputedStyle(bar).backgroundColor, footer: getComputedStyle(legal).backgroundColor
  };
});

async function capture(page, name, bottom = false) {
  if (!dir) return;
  await mkdir(dir, { recursive: true });
  await page.evaluate(async () => {
    await document.fonts.ready;
    const root = document.querySelector(".atlas-desk") ?? document.querySelector(".note-studio");
    const src = root && getComputedStyle(root).getPropertyValue("--study-art").trim().match(/url\(["']?(.+?)["']?\)/)?.[1];
    if (src) { const image = new Image(); image.src = src; await image.decode(); }
  });
  await page.evaluate(bottom => window.scrollTo(0, bottom ? document.documentElement.scrollHeight : 0), bottom);
  await page.screenshot({ path: dir + "/" + name + ".png", animations: "disabled",
    style: "nextjs-portal {display:none !important;}" });
}

test.beforeEach(async ({ page, context, request, baseURL }) => {
  await request.post(fixtureURL + "/reset?subjectCanvas=1&reviewSubjects=1&resume=reader");
  await context.addCookies([{ name: "study_atlas_supabase_access", value: "student-fixture", url: baseURL }]);
  await page.addInitScript(() => localStorage.setItem("study-atlas-cookie-consent", "necessary"));
  await page.emulateMedia({ reducedMotion: "reduce" });
});

for (const [label, width, height] of [["desktop", 1440, 900], ["phone", 390, 844], ["wide", 1720, 960]]) {
  test("FR uses the full viewport behind navigation and the footer on " + label, async ({ page, context }) => {
    await page.setViewportSize({ width, height });
    // The dev-only Next.js badge sits over the phone tab bar's first tab.
    await page.addInitScript(() => addEventListener("DOMContentLoaded", () =>
      document.head.append(Object.assign(document.createElement("style"), { textContent: "nextjs-portal{display:none!important}" }))));
    let mock;
    if (dir && reference && label !== "wide") {
      mock = await context.newPage();
      await mock.setViewportSize({ width, height });
      await mock.emulateMedia({ reducedMotion:"reduce" });
      await mock.goto(pathToFileURL(reference).href);
    }
    for (const [name, appButton, refButton, path] of [
      ["cards", "Cards", "Cards", "/study/flashcards"], ["notes", "Notes", "Notes", "/study/notes"], ["focus", "Focus", "Focus", "/study/focus"],
    ]) {
      await page.goto(path, { waitUntil: "networkidle" });
      await expect(surface(page)).toHaveAttribute("data-subject", "all");
      await expect.poll(async () => (await paper(page)).fill).toBe("rgb(238, 240, 250)");
      await rack(page).getByRole("button", { name: /^FR/ }).click();
      await expect(surface(page)).toHaveAttribute("data-subject", "fr");
      const p = await paper(page);
      expect(p.width).toBe(p.viewportWidth);
      expect([p.left,p.top,p.right,p.bottom]).toEqual(["0px","0px","0px","0px"]);
      expect(p.fill).toBe("rgb(204, 221, 255)");
      expect(p.backing).toBe(p.fill);
      expect(p.art).toContain("/recall/book-open.webp");
      expect(p.z).toBe("-1");
      expect(p.bar).toBe("rgba(255, 255, 255, 0.463)");
      expect(p.footer).toBe("rgba(0, 0, 0, 0)");
      await expect(surface(page)).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
      await expect(nav(page).getByRole("link", { name: appButton, exact: true })).toHaveAttribute("aria-current", "page");
      if (label !== "wide") await capture(page, "actual-" + label + "-" + name);
      if (mock) {
        await mock.getByRole("button", { name: refButton, exact: true }).click();
        await expect(mock.getByRole("button", { name: /^FR/ })).toHaveAttribute("aria-pressed", "true");
        await capture(mock, "original-" + label + "-" + name);
      }
      if (name === "cards") await expect(page.locator("#study-question")).toHaveText("What is the recoverable amount?");
      if (name === "notes") await expect(page.getByRole("link", { name: "Lease accounting", exact: true })).toBeVisible();
      if (name === "focus") await expect(page.getByRole("heading", { name: "Financial Reporting", exact: true })).toBeVisible();
      if (label === "phone" && name === "notes") await capture(page, "actual-phone-notes-scrolled", true);
    }
    await nav(page).getByRole("link", { name: "Today", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Today", exact: true })).toBeVisible();
    await expect(rack(page)).toHaveCount(0);
    await expect.poll(async () => (await paper(page)).fill).toBe("rgb(238, 240, 250)");
    expect(await paper(page)).toMatchObject({opacity: "0.7", filter: "saturate(0.38)"});
    if (label !== "wide") await capture(page, "actual-" + label + "-today");
    if (label === "phone") await nav(page).getByRole("button", { name: /^More destinations/ }).click();
    await nav(page).getByRole("link", { name: "Calendar", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Calendar", exact: true })).toBeVisible();
    await expect(rack(page)).toHaveCount(0);
    await expect.poll(async () => (await paper(page)).fill).toBe("rgb(238, 240, 250)");
    expect(await paper(page)).toMatchObject({opacity: "0.7", filter: "saturate(0.38)"});
    if (label === "desktop") await capture(page, "actual-desktop-calendar");
    if (mock) await mock.close();
  });
}

test("all non-study signed-in destinations keep the grey-periwinkle shell and have no subject rack", async ({page}) => {
  test.slow();
  for (const path of [
    "/", "/calendar", "/study/files", "/study/files/" + pdfId, "/course-track", "/analysis",
    "/ai-studio/ask", "/settings", "/onboarding", "/privacy", "/terms", "/accessibility",
  ]) {
    await test.step(path, async () => {
      await page.goto(path);
      await expect(page.getByRole("banner")).toBeVisible();
      await expect(nav(page)).toBeVisible();
      await expect(rack(page)).toHaveCount(0);
      await expect.poll(async () => (await paper(page)).fill).toBe("rgb(238, 240, 250)");
      const p = await paper(page);
      expect(p).toMatchObject({opacity: "0.7", filter: "saturate(0.38)", left:"0px", top:"0px", right:"0px", bottom:"0px"});
      expect(p.art).toContain("/recall/book-open.webp");
      expect(p.width).toBe(p.viewportWidth);
    });
  }
});

for (const theme of ["light","dark"]) {
  test("neutral paper is consistent across planning and study pages in " + theme, async ({page}) => {
    await page.addInitScript(value => localStorage.setItem("study-atlas-theme", value),theme);
    let first;
    for (const path of ["/","/calendar","/study/focus","/study/flashcards","/study/notes","/account"]) {
      await page.goto(path);
      const state = await paper(page);
      expect(state.art).toContain("book-open.webp");
      expect(Number(state.opacity)).toBeGreaterThan(.45);
      if (theme === "dark") expect(state.filter).toContain("invert(1)");
      first ??= state;
      for (const key of ["fill","backing","art","opacity","filter","bar"]) {
        expect(state[key],path + " " + key).toBe(first[key]);
      }
    }
  });
}
