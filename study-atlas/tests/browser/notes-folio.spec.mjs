import { expect, test } from "@playwright/test";
import { fixtureURL, pdfId } from "./notes-fixture.mjs";

test("Notes inspects a single saved page, switches detail, and opens in context", async ({ page, context, request, baseURL }) => {
  await request.post(fixtureURL + "/reset?resume=reader");
  await context.addCookies([{ name: "study_atlas_supabase_access", value: "student-fixture", url: baseURL }]);
  await page.setViewportSize({ width: 1100, height: 830 });
  await page.addInitScript(() => localStorage.setItem("study-atlas-cookie-consent", "necessary"));
  await page.goto("/study/notes");

  const detail = page.getByRole("complementary", { name: "Document details" });
  await expect(detail.getByRole("heading", { name: "Existing PDF" })).toBeVisible();
  await expect(detail.locator("canvas")).toHaveCount(0);
  await detail.getByRole("button", { name: "Preview page 2" }).click();
  await expect(detail.getByRole("img", { name: "PDF preview, page 2" })).toBeVisible();
  if (process.env.ATLAS_EDITORIAL_CAPTURES) {
    await page.screenshot({ path: process.env.ATLAS_EDITORIAL_CAPTURES + "/notes-preview.png",
      style: "nextjs-portal { display: none !important; }" });
  }
  await detail.getByRole("button", { name: "Hide preview" }).click();
  await expect(detail.locator("canvas")).toHaveCount(0);
  await page.getByRole("button", { name: "Show details for Existing notebook" }).click();
  await expect(detail.getByRole("heading", { name: "Existing notebook" })).toBeVisible();
  await expect(detail.locator("canvas")).toHaveCount(0);
  await detail.getByRole("link", { name: /Continue Existing PDF/ }).click();
  await expect(page).toHaveURL(new RegExp(`/study/notes/${pdfId}\\?page=2`));
});

test("Notes preview includes saved ink without entering the reader", async ({ page, context, request, baseURL }) => {
  await request.post(fixtureURL + "/reset?resume=reader&page=1");
  await context.addCookies([{ name: "study_atlas_supabase_access", value: "student-fixture", url: baseURL }]);
  await page.addInitScript(() => localStorage.setItem("study-atlas-cookie-consent", "necessary"));
  await page.goto("/study/notes");
  const detail = page.getByRole("complementary", { name: "Document details" });
  await detail.getByRole("button", { name: "Preview page 1" }).click();
  await expect(detail.locator(".folio-pdf-preview polyline")).toHaveAttribute("points", "100,100 200,200");
  await expect(page).toHaveURL(/\/study\/notes$/);
});
