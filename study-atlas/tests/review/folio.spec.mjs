import { expect, test } from "@playwright/test";
import { fixtureURL } from "../browser/notes-fixture.mjs";

// Interactive review only. The normal test suite does not run this file.
test("Study Atlas • Close the Chrome window to end your local review", async ({ page, context, request, baseURL, headless }) => {
  expect(baseURL).toBe("http://127.0.0.1:3276");
  expect(fixtureURL).toBe("http://127.0.0.1:3277");
  const seeded = await request.post(fixtureURL + "/reset?resume=reader&course=1&folio=1&reviewSubjects=1&subjectCanvas=1&longReview=1");
  expect(seeded.ok()).toBeTruthy();
  await context.addCookies([{name:"study_atlas_supabase_access", value:"student-fixture", url:baseURL}]);
  await page.addInitScript(() => localStorage.setItem("study-atlas-cookie-consent", "necessary"));
  await page.goto("/");
  await expect(page.getByRole("link", { name: /Continue studying.*Audit sampling/ })).toBeVisible();
  if (headless) {
    await page.getByRole("link", { name: "Cards", exact: true }).first().click({ timeout: 8000 });
    const subjects = page.getByRole("group", { name: "Switch subject" });
    await expect(subjects.getByRole("button")).toHaveCount(6);
    await page.getByRole("button", { name: "More destinations" }).click();
    await expect(page.getByRole("link", { name: "Course Track", exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator(".recall-paper")).toHaveAttribute("data-subject", "all");
    await subjects.getByRole("button", { name: /^AFM/ }).click();
    const options = page.getByRole("button", { name: "Review options" });
    await options.click();
    const deck = page.getByRole("combobox", { name: "Chapter / deck" });
    const selected = await deck.selectOption({ label: "Forwards" });
    await page.getByRole("button", { name: "Done", exact: true }).click();
    await subjects.getByRole("button", { name: /^Audit/ }).click();
    await options.click();
    await expect(deck).toHaveValue("all");
    await page.keyboard.press("Escape");
    await subjects.getByRole("button", { name: /^AFM/ }).click();
    await options.click();
    await expect(deck).toHaveValue(selected[0]);
    await page.keyboard.press("Escape");
    await page.goto("/study/notes");
    await page.getByRole("button", { name: "Preview page 2" }).click();
    await expect(page.getByRole("img", { name: "PDF preview, page 2" })).toBeVisible({timeout:30000});
    await subjects.getByRole("button", { name: /^FR/ }).click();
    await expect(page.locator(".folio-notes")).toHaveAttribute("data-subject", "fr");
    await expect(page.getByRole("link", { name: "Lease accounting", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Audit sampling", exact: true })).toHaveCount(0);
    await page.goto("/study/focus");
    await expect(page.locator(".study-focus-paper")).toHaveAttribute("data-subject", "all");
    await subjects.getByRole("button", { name: /^FR/ }).click();
    await expect(page.getByRole("heading", { name: "Financial Reporting" })).toBeVisible();
    return;
  }
  console.log("Local sample account. Use synthetic data only. Closing the preview discards all changes.");
  await page.waitForEvent("close", { timeout: 0 });
});
