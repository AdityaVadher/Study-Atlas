import { expect, test } from "@playwright/test";
import { fixtureURL } from "./notes-fixture.mjs";

const signIn = (context, baseURL) => context.addCookies([
  { name: "study_atlas_supabase_access", value: "student-fixture", url: baseURL },
]);

test("focus links to the exact reading location without stopping the clock", async ({ page, context, request, baseURL }) => {
  await request.post(fixtureURL + "/reset?resume=reader");
  await signIn(context, baseURL);
  await page.addInitScript(() => localStorage.setItem("study-atlas-cookie-consent", "necessary"));
  await page.goto("/study/focus");
  await page.getByRole("button", { name: "Start focus" }).click();
  await expect(page.getByRole("progressbar", { name: "Focus session elapsed" })).toBeVisible();
  await page.getByRole("link", { name: /Continue reading.*Page 2.*Existing PDF/ }).click();
  await expect(page).toHaveURL(/\/study\/notes\/.+\?page=2/);
  await page.goto("/study/focus");
  await expect(page.getByRole("button", { name: "Pause", exact: true })).toBeVisible();
});

test("practice progress and completion keep keyboard focus in the study flow", async ({ page, context, request, baseURL }) => {
  await request.post(fixtureURL + "/reset?scheduled=1");
  await signIn(context, baseURL);
  await page.addInitScript(() => localStorage.setItem("study-atlas-cookie-consent", "necessary"));
  await page.goto("/study/flashcards");
  await page.getByRole("button", { name: "Start practice" }).click();
  const progress = page.getByRole("progressbar", { name: "Cards reviewed" });
  await expect(progress).toHaveAttribute("max", "1");
  await page.getByRole("button", { name: /Show answer/ }).press("Enter");
  await expect(page.getByRole("button", { name: /Again/ })).toBeFocused();
  await page.keyboard.press("3");
  await expect(page.getByRole("heading", { name: "Practice complete" })).toBeFocused();
  await expect(page.getByText("1 card practised this visit.")).toBeVisible();
});

test("review switches subjects without losing a revealed card or rating another subject", async ({ page, context, request, baseURL }) => {
  await request.post(fixtureURL + "/reset?reviewSubjects=1");
  await signIn(context, baseURL);
  await page.addInitScript(() => localStorage.setItem("study-atlas-cookie-consent", "necessary"));
  const reviews = [];
  page.on("request", req => {
    if (req.url().endsWith("/api/review")) reviews.push(req.postDataJSON());
  });
  const capture = async name => {
    const dir = process.env.ATLAS_REVIEW_CAPTURES;
    if (!dir) return;
    await page.evaluate(() => document.fonts.ready);
    await page.locator(".recall-paper").evaluate(async el => {
      const img = new Image();
      img.src = getComputedStyle(el).getPropertyValue("--study-art").trim().replace(/^url\(["']?|["']?\)$/g, "");
      await img.decode();
    });
    await page.screenshot({ path: dir + "/" + name + ".png", animations: "disabled",
      style: "nextjs-portal { display: none !important; }" });
  };
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/study/flashcards");
  const switcher = page.getByRole("group", { name: "Switch subject" });
  const afm = switcher.getByRole("button", { name: /^AFM/ });
  const audit = switcher.getByRole("button", { name: /^Audit/ });
  await expect(switcher.getByRole("button")).toHaveCount(6);
  await capture("initial");
  await afm.click();
  await capture("afm");
  await page.getByRole("button", { name: "Show answer" }).click();
  await expect(page.locator("#study-answer")).toContainText("delivery date");

  await audit.click();
  await capture("audit");
  await expect(page.locator("#study-answer")).toHaveCount(0);
  await expect(page.locator("#study-question")).toContainText("test of controls");
  await afm.click();
  await expect(page.locator("#study-answer")).toContainText("delivery date");
  await capture("answer");
  await expect(page.getByRole("button", { name: "Review options" })).toBeInViewport({ ratio: .99 });
  expect(reviews).toHaveLength(0);
  const saved = page.waitForResponse(r => r.url().endsWith("/api/review"));
  await page.getByRole("button", { name: "Good", exact: true }).click();
  const result = await saved;
  expect(result.ok(), await result.text()).toBeTruthy();
  const { card } = await result.json();
  expect(card.reps).toBe(1);
  expect(card.state).not.toBe(0);
  await expect(page.locator("#study-question")).toContainText("hedge");
  await expect.poll(() => reviews.length).toBe(1);
  expect(reviews[0].rating).toBe(3);
  expect(card.id).toBe(reviews[0].cardId);
  await audit.click();
  await afm.click();
  await expect(page.locator("#study-question")).toContainText("hedge");
  await expect(page.locator("#study-answer")).toHaveCount(0);
  await afm.press("ArrowRight");
  await expect(page.locator("#study-question")).toContainText("recoverable amount");
  for (const [width, height] of [[320,568],[390,844],[820,1180],[1280,800]]) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(switcher).toBeVisible();
    await capture("financial-reporting-" + width);
    expect(await switcher.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width + 1);
  }
});
