import { expect, test } from "@playwright/test";

const fixture = "http://127.0.0.1:3277";

test.beforeEach(async ({ request, context, baseURL }) => {
  await request.post(fixture + "/reset?sources=1");
  await context.addCookies([{ name: "study_atlas_supabase_access", value: "student-fixture", url: baseURL }]);
});

async function chooseSource(page, label) {
  await page.getByRole("button", { name: "Review options", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Review options" });
  await dialog.getByRole("radio", { name: label, exact: true }).check();
  await dialog.getByRole("button", { name: "Done" }).click();
}

test("the source filter separates textbook and past-paper cards", async ({ page }) => {
  await page.goto("/study/flashcards");
  await chooseSource(page, "Textbook");
  await expect(page.locator("#study-question")).toHaveText("When is a lease classified as finance?");
  await expect(page.locator(".recall-count")).toContainText("1 of 1");
  await chooseSource(page, "Past papers");
  await expect(page.locator("#study-question")).toHaveText("RTP: compute the lease liability.");
  await expect(page.locator(".recall-count")).toContainText("1 of 1");
});

test("an MCQ is marked when an option is tapped, then graded and scheduled", async ({ page }) => {
  await page.goto("/study/flashcards");
  await chooseSource(page, "MCQs");
  await expect(page.locator("#study-question")).toHaveText("Which standard covers leases?");
  await expect(page.locator(".recall-count")).toContainText("1 of 2");
  await page.locator(".mcq-option", { hasText: "Ind AS 7" }).click();
  await expect(page.locator(".mcq-result")).toHaveText("Not quite. The answer is (b).");
  await expect(page.locator(".mcq-option[data-state=correct]")).toContainText("Ind AS 116");

  const saved = page.waitForRequest(request => request.url().endsWith("/api/cards/mcq") && request.method() === "POST");
  await page.getByRole("button", { name: "Again", exact: false }).first().click();
  await page.getByRole("button", { name: "Next card" }).click();
  expect((await saved).postDataJSON().rating).toBe(1);
  expect((await (await saved).response()).status()).toBe(200);

  await expect(page.locator("#study-question")).toHaveText("Which rate discounts the payments?");
  await page.getByRole("button", { name: "Focus cards" }).click();
  const focus = page.getByRole("dialog", { name: "Focus cards" });
  await focus.locator(".mcq-option", { hasText: "Implicit rate" }).click();
  await expect(focus.locator(".mcq-result")).toContainText("Correct.");
  await page.keyboard.press("3");
  await focus.getByRole("button", { name: "Next card" }).click();
  await expect(page.getByRole("heading", { name: "Set complete" })).toBeVisible();
});

test("cards are tagged from the card face and tagging can be turned off", async ({ page }) => {
  await page.goto("/study/flashcards");
  const strip = page.getByRole("group", { name: "Tag this card" });
  const saved = page.waitForRequest(request => request.method() === "PATCH" && request.url().includes("/api/cards/"));
  await strip.getByRole("button", { name: "Tag A, High priority" }).click();
  expect((await saved).postDataJSON()).toEqual({ rank: "A" });
  await expect(strip.getByRole("button", { name: "Tag A, High priority" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Review options", exact: true }).click();
  await page.getByRole("switch", { name: "Tag cards while studying" }).uncheck();
  await page.getByRole("button", { name: "Done" }).click();
  await expect(strip).toHaveCount(0);
  await page.reload();
  await expect(page.locator("#study-question")).toBeVisible();
  await expect(strip).toHaveCount(0);
});

test("the subject arrow in Deck progress stays put on hover and opens the row", async ({ page }) => {
  await page.goto("/analysis");
  const row = page.locator(".subject-progress-row").first();
  // Where the arrow's containing block starts decides where it lands; a hover transform must not change it.
  const arrow = () => row.evaluate(el => {
    const style = getComputedStyle(el, "::before");
    let box = el;
    while (box && getComputedStyle(box).position === "static" && getComputedStyle(box).transform === "none") box = box.parentElement;
    const rect = box.getBoundingClientRect();
    return { x: Math.round(rect.left + box.clientLeft + parseFloat(style.left)), y: Math.round(rect.top + box.clientTop + parseFloat(style.top)) };
  });
  await row.scrollIntoViewIfNeeded();
  const still = await arrow();
  await row.hover();
  await page.waitForTimeout(300);
  expect(await arrow()).toEqual(still);
  await row.click();
  await expect(page.locator(".subject-progress").first()).toHaveAttribute("open", "");
});
