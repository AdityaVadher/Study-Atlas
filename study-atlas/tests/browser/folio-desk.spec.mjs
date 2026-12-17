import { expect, test } from "@playwright/test";
import { fixtureURL, pdfId } from "./notes-fixture.mjs";

test.beforeEach(async ({ request, page, context, baseURL }) => {
  await request.post(fixtureURL + "/reset?resume=reader&cards=1");
  await context.addCookies([{ name: "study_atlas_supabase_access", value: "student-fixture", url: baseURL }]);
  await page.addInitScript(() => localStorage.setItem("study-atlas-cookie-consent", "necessary"));
  await page.goto("/");
});

test("Quick find opens a matching note at its saved page, not the first page", async ({ page, request }) => {
  expect((await request.get("/api/quick-find")).status()).toBe(401);
  await page.keyboard.press("Control+k");
  const field = page.getByRole("searchbox", { name: "Search study materials" });
  await field.fill("Existing PDF");
  const match = page.getByRole("option", { name: /Existing PDF.*Page 2/ });
  await expect(match).toBeVisible();
  await field.press("ArrowDown");
  await expect(match).toHaveAttribute("aria-selected", "true");
  await field.press("Enter");
  await expect(page).toHaveURL(new RegExp("/study/notes/" + pdfId + "\\?page=2"));
});

test("Date strip retains drafts and lets students plan and edit tomorrow without changing today", async ({ page }) => {
  const dates = page.getByRole("group", { name: "Next seven days" }).getByRole("button");
  const input = page.getByRole("textbox", { name: "Study task" });
  await expect(dates).toHaveCount(7);
  await input.fill("Today's revision");
  await dates.nth(1).click();
  await expect(input).toHaveValue("");
  await input.fill("Practice");
  await input.press("Enter");
  await page.getByRole("button", { name: "Edit Practice" }).click();
  const edit = page.getByRole("textbox", { name: "Edit task" });
  await edit.fill("Practice leases");
  await edit.press("Enter");
  await expect(page.getByRole("checkbox", { name: "Practice leases" })).toBeVisible();
  await dates.first().click();
  await expect(input).toHaveValue("Today's revision");
  await expect(page.getByRole("checkbox", { name: "Practice leases" })).toHaveCount(0);
  await page.reload();
  await dates.nth(1).click();
  await expect(page.getByRole("checkbox", { name: "Practice leases" })).toBeVisible();
});

test("Today keeps completed work available to reopen", async ({ page }) => {
  const input = page.getByRole("textbox", { name: "Study task" });
  await input.fill("Review lease example");
  await input.press("Enter");
  const item = page.getByRole("checkbox", { name: "Review lease example" });
  await item.click();
  const completed = page.getByText("Completed (1)", { exact: true });
  await expect(completed).toBeVisible();
  await completed.click();
  await expect(item).toBeChecked();
  await item.click();
  await expect(completed).toHaveCount(0);
  await expect(item).not.toBeChecked();
});
