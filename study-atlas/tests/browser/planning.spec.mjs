import { expect, test } from "@playwright/test";
import { fixtureURL } from "./notes-fixture.mjs";

const studyDate = (offset = 0) =>
  new Date(Date.now() + 330 * 60000 + offset * 86400000).toISOString().slice(0, 10);

test.beforeEach(async ({ page, context, request, baseURL }) => {
  await request.post(fixtureURL + "/reset");
  await context.addCookies([{ name: "study_atlas_supabase_access", value: "student-fixture", url: baseURL }]);
  await page.addInitScript(() => {
    localStorage.setItem("study-atlas-theme", "dark");
    localStorage.setItem("study-atlas-density", "compact");
  });
});

test("Calendar distinguishes today, future revision and past work, with modal keyboard and history", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  const plan = await page.request.post("/api/settings", { data: {
    dailyFocusMinutes: 60,
    studyPlan: {
      course: "Other", group: null, subjects: ["Evidence"], days: [0,1,2,3,4,5,6],
      start: studyDate(), examDate: studyDate(40),
    },
  }});
  expect(plan.ok()).toBeTruthy();
  await page.goto("/calendar");
  const button = name => page.getByRole("button", { name, exact: true });
  await button("Necessary only").click();
  const tomorrow = page.getByRole("link", { name: "Plan tomorrow" });
  await tomorrow.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toHaveAccessibleName(/\d{4}/);
  await expect(dialog).toContainText("Revision: Evidence");
  await expect(dialog).toContainText("Study plan");
  await expect(dialog).not.toContainText(/Focus logged|Achievement|Open day|Review[s]? logged/);
  const close = button("Close day");
  await expect(close).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(dialog.getByLabel("Study task")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(close).toBeFocused();
  await page.keyboard.press("Alt+Digit2");
  await expect(page).toHaveURL(new RegExp("day=" + studyDate(1)));
  await dialog.getByLabel("Study task").fill("Evidence" + "a".repeat(135));
  await button("Add task").click();
  await dialog.getByRole("button", { name: /^Remove Evidence/ }).click();
  await expect(button("Delete")).toBeVisible();
  expect(await dialog.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  await button("Cancel").click();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(tomorrow).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.setViewportSize({ width: 820, height: 1180 });
  const today = page.locator('[aria-current="date"]');
  await expect(today).toHaveAccessibleName(/Today/);
  await today.click();
  await expect(dialog).toHaveAccessibleName(/Today/);
  await expect(dialog).toContainText("Progress today");
  await expect(dialog).toContainText("Today’s plan");
  await page.goBack();
  await expect(dialog).toHaveCount(0);
  await expect(today).toBeFocused();
  const past = studyDate(-15);
  await page.goto("/calendar?day=" + past);
  await expect(dialog).toContainText("Study history");
  await expect(dialog).toContainText("Task history");
  await close.click();
  await expect(dialog).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp("month=" + past.slice(0,7)));
  await expect(page.locator("#day-" + past)).toBeFocused();
  await page.getByRole("link", { name: "Next month" }).click();
  const selected = page.locator(".calendar-month a[aria-haspopup=dialog]").first();
  await expect.poll(() => page.url()).not.toContain("month=" + past.slice(0,7));
  const before = page.url();
  await selected.click();
  await expect(dialog).toBeVisible();
  await page.mouse.click(5, 5);
  await expect(dialog).toHaveCount(0);
  expect(page.url()).toBe(before);
  await expect(selected).toBeFocused();
});

test("Running and paused prompts restore exact task state, mini controls and one retry log", async ({ page }) => {
  const now = Date.now();
  const task = "Evidence" + "x".repeat(110);
  await page.clock.setFixedTime(now - 120000);
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto("/calendar");
  const button = name => page.getByRole("button", { name, exact: true });
  await button("Necessary only").click();
  await page.getByLabel("Study task").fill(task);
  await button("Add task").click();
  await button("Focus on " + task).click();
  await button("Show full title").click();
  await expect(page.getByRole("heading", {name: task})).toHaveText(task);
  await button("Show less").click();
  await button("Start focus").click();
  await page.clock.setFixedTime(now - 59000);
  await button("End session").click();
  await expect(button("Log 1 min and end")).toBeVisible();
  await expect(button("Log 1 min and end")).toBeInViewport();
  await page.clock.setFixedTime(now - 10000);
  await button("Cancel").click();
  await expect(button("Pause")).toBeVisible();
  await expect(page.locator(".focus-clock")).toHaveText("23:59");
  await expect(page.getByText("1:01 elapsed · 25 min planned")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await button("Full focus").click();
  await button("End session").click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", {name: "Full focus"})).toBeVisible();
  await expect(button("Pause")).toBeVisible();
  await button("Exit full focus").click();
  await page.goto("/study/notes");
  await page.getByRole("link", {name: "Existing notebook", exact: true}).click();
  const mini = page.getByRole("complementary", {name: "Quick focus"});
  await expect(mini).toContainText(task);
  await button("Pause timer").click();
  await expect(mini).toContainText("Paused");
  await page.clock.setFixedTime(now);
  await button("Resume timer").click();
  await expect(mini).toContainText("23:59 remaining");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await mini.getByRole("link").click();
  await button("Pause").click();
  await button("End session").click();
  await page.keyboard.press("Escape");
  await expect(button("Resume")).toBeVisible();
  const attempts = [];
  await page.route("**/api/pomodoro-sessions", async route => {
    attempts.push(route.request().postDataJSON());
    if (attempts.length === 1) await route.fulfill({status: 503, json: {ok: false}});
    else await route.continue();
  });
  await button("End session").click();
  await button("Log 1 min and end").click();
  await expect(page.getByText("Calendar sync pending.", {exact: false})).toBeVisible();
  await button("Retry now").click();
  await expect(page.getByText("1 minute logged to " + task)).toBeVisible();
  expect(attempts).toHaveLength(2);
  expect(attempts[0]).toEqual(attempts[1]);
  expect(attempts[1].task.date).toBe(studyDate());
  await button("Back to my plan").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("1 min · 1 session")).toBeVisible();
  await expect(dialog.getByRole("checkbox", {name: /^Evidence/})).not.toBeChecked();
});

test("Course Track opens a specific unchecked step without marking it; plan remains separate", async ({page, request}) => {
  await page.setViewportSize({width:320, height:740});
  await request.post(fixtureURL + "/reset?course=1");
  await page.goto("/course-track");
  await page.getByRole("button", {name:"Necessary only"}).click();
  await expect(page.getByRole("heading", {name:"Leases",level:2})).toBeVisible();
  await page.getByRole("button", {name:"Start revision 1"}).click();
  await expect(page.getByRole("button", {name:"Rev 1 · Leases",pressed:false})).toBeFocused();
  await expect(page.getByLabel("Chapter name")).toBeVisible();
  await expect(page.getByRole("button", {name:"Lecture · Leases",pressed:true})).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  await page.goto("/onboarding", { waitUntil: "networkidle" });
  await page.getByLabel("Target exam date").fill(studyDate(30));
  await page.getByRole("button", {name:"Sun", exact:true}).click();
  await expect(page.getByText("Revise today: Financial Reporting")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
});

test("Ask keeps the query and distinguishes quotes, matches, no results and failure", async ({page}) => {
  await page.setViewportSize({width:320, height:740});
  const quote = {source_label:"Leases · p. 18", href:"/study/files/fixture?page=18", passage:"A sample excerpt."};
  const replies = [
    {answers:[quote], matches:[], unavailable:false},
    {answers:[], matches:[{...quote, href:null}], unavailable:true},
    {answers:[], matches:[], unavailable:false},
    {error:"Try again in a minute."},
  ];
  await page.route("**/api/ask", route => {
    const json = replies.shift();
    return route.fulfill({json, status:json.error ? 429 : 200});
  });
  await page.goto("/ai-studio/ask");
  await page.getByRole("button", {name:"Necessary only"}).click();
  const query = page.getByLabel("What would you like to find?");
  const submit = page.locator("form:has(#question) button");
  await expect(submit).toHaveAttribute("aria-describedby","ask-disclosure");
  await query.fill("What is a lease?");
  await submit.click();
  await expect(page.getByRole("heading", {name:"Verified quotes"})).toBeVisible();
  await expect(page.getByRole("link", {name:quote.source_label})).toHaveAttribute("href",quote.href);
  await submit.click();
  await expect(page.getByRole("heading", {name:"Related passages"})).toBeVisible();
  await expect(page.getByText("Verified quotes")).toHaveCount(0);
  await submit.click();
  await expect(page.getByText("No matching passages")).toBeVisible();
  await submit.click();
  await expect(page.getByText(/Try again in a minute/)).toBeVisible();
  await expect(query).toHaveValue("What is a lease?");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
});
