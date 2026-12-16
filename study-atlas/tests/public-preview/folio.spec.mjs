import { expect, test } from "@playwright/test";

test("sample preview works on its own without a backend, cookies or writes", async ({ page }) => {
  const errors = [];
  const apiCalls = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("request", request => {
    const url = new URL(request.url());
    if (url.pathname.startsWith("/api/") || (url.hostname !== "127.0.0.1")) {
      apiCalls.push(url.pathname);
    }
  });
  await page.setViewportSize({ width: 390, height: 844 });
  const response = await page.goto("/");
  expect(response?.headers()["x-robots-tag"]).toBe("noindex, nofollow");
  await expect(page).toHaveURL(/\/folio-preview$/);
  const nav = page.getByRole("navigation", { name: "Primary navigation" });
  for (const width of [320, 390, 820, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    await expect(nav.getByRole("button",{name:"Calendar",exact:true})).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  const button = name => page.getByRole("button", { name, exact: true });
  const rack = page.getByRole("group",{name:"Switch subject"});
  await expect(rack).toHaveCount(0);
  await page.getByRole("button", {name:/Continue studying.*Page 2/}).click();
  await expect(page.getByRole("complementary",{name:"Document details"})).toContainText("Page 2");
  await rack.getByRole("button",{name:/^FR/}).click();
  await expect(page.getByRole("heading", { name: "Cash flow examples", exact: true })).toBeVisible();
  const initial = page.getByRole("button", {name:"Show details for Cash flow examples"});
  await expect(initial).toHaveAttribute("aria-pressed","true");
  await expect(initial.locator("..")).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect.poll(() => initial.evaluate(el => getComputedStyle(el, "::before").borderRadius)).toBe("50%");
  await nav.getByRole("button",{name:"Cards",exact:true}).click();
  await rack.getByRole("button",{name:/^FR/}).click();
  await button("Show answer").click();
  await expect(page.locator("#study-answer")).toContainText("higher");
  await rack.getByRole("button",{name:/^Audit/}).click();
  await expect(page.locator("#study-answer")).toHaveCount(0);
  await rack.getByRole("button",{name:/^FR/}).click();
  await expect(page.locator("#study-answer")).toContainText("higher");
  await button("Good").click();
  await expect(page.getByText("All caught up for now")).toBeVisible();
  await nav.getByRole("button",{name:"Focus",exact:true}).click();
  await button("Start focus").click();
  await expect(page.getByRole("timer")).not.toHaveText("25:00");
  await button("Pause").click();
  await button("Full focus").click();
  await expect(page.getByRole("dialog",{name:"Full focus"})).toBeVisible();
  await button("Close").click();
  await nav.getByRole("button",{name:"Calendar",exact:true}).click();
  await expect(rack).toHaveCount(0);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  expect(apiCalls).toEqual([]);
  expect(errors).toEqual([]);
});
