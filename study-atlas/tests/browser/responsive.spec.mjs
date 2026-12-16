import { test, expect } from "@playwright/test";

for (const [width, height] of [[390, 844], [820, 1180], [1366, 768]]) {
  test("sign-in and privacy fit " + width + "x" + height, async ({ page }) => {
    await page.setViewportSize({ width, height });
    for (const path of ["/account", "/privacy"]) {
      const response = await page.goto(path);
      expect(response.status()).toBe(200);
      await expect(page.getByRole("navigation", { name: "Primary navigation" })).toHaveCount(0);
      if (path === "/account") {
        await expect(page.getByText("Read, annotate and review your study material in one place.")).toBeVisible();
        await expect(page.getByRole("img", { name: /Study Atlas Notes/ })).toHaveJSProperty("complete", true);
        await expect(page.getByRole("img", { name: /Study Atlas Notes/ })).toHaveJSProperty("naturalWidth", 1920);
        await expect(page.getByText("Verified account backend")).toHaveCount(0);
        await expect(page.locator('input[type="email"]')).toBeInViewport();
      } else {
        await expect(page).toHaveTitle(/Privacy/);
      }
      const overflow = await page.evaluate(async () => {
        await document.fonts.ready;
        return document.documentElement.scrollWidth - innerWidth;
      });
      expect(overflow, path).toBeLessThanOrEqual(1);
    }
  });
}

test("public account actions open the right form without submitting", async ({ page }) => {
  await page.goto("/account");
  const button = name => page.getByRole("button", { name, exact: true });
  await button("Necessary only").click();
  await button("Create account").click();
  await expect(page.getByLabel("Name", { exact: true })).toBeVisible();
  await expect(button("Send verification code")).toBeVisible();
  await button("Back to sign in").click();
  await button("Forgot password?").click();
  await expect(button("Send reset code")).toBeVisible();
  await expect(page.getByLabel("Password", { exact: true })).toHaveCount(0);
  await button("Back to sign in").click();
  await expect(button("Sign in")).toBeVisible();
  await expect(page.getByLabel("Password", { exact: true })).toBeVisible();
});
