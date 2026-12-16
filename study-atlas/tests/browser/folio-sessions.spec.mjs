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
