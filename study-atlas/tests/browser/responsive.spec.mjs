import { test, expect } from "@playwright/test";

for (const [width, height] of [[390, 844], [820, 1180], [1366, 768]]) {
  test("sign-in and privacy fit " + width + "x" + height, async ({ page }) => {
    await page.setViewportSize({ width, height });
    for (const path of ["/account", "/privacy"]) {
      const response = await page.goto(path);
      expect(response.status()).toBe(200);
      if (path === "/account") {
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
