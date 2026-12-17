import { test, expect } from "@playwright/test";
import { fixtureURL } from "./notes-fixture.mjs";

test.beforeEach(async ({ page, context, request, baseURL }) => {
  await request.post(fixtureURL + "/reset?subjectCanvas=1&reviewSubjects=1&resume=reader&longReview=1");
  await context.addCookies([{ name: "study_atlas_supabase_access", value: "student-fixture", url: baseURL }]);
  await page.addInitScript(() => localStorage.setItem("study-atlas-cookie-consent", "necessary"));
});

const capture = async (page, name) => {
  const dir = process.env.ATLAS_REFINEMENT_CAPTURES;
  if (dir) await page.screenshot({path: dir + "/" + name + ".png", animations: "disabled",
    style: "nextjs-portal { display:none !important; }"});
};

test("revealing a short answer keeps the question anchored and grades equally weighted", async ({page}) => {
  await page.goto("/study/flashcards");
  await page.getByRole("button",{name:/^FR ·/}).click();
  const question = page.locator("#study-question");
  await expect(question).toContainText("recoverable");
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(document.getAnimations().filter(a => Number.isFinite(a.effect.getTiming().iterations)).map(a => a.finished.catch(()=>{})));
  });
  const before = await question.boundingBox();
  await page.getByRole("button",{name:"Show answer"}).click();
  await expect(page.locator("#study-answer")).toContainText("higher");
  const after = await question.boundingBox();
  expect(Math.abs(before.y-after.y)).toBeLessThan(1);
  expect(after.height).toBe(before.height);
  const grades = page.locator(".recall-actions button");
  await expect(grades).toHaveCount(4);
  const fills = await grades.evaluateAll(items=>items.map(el=>getComputedStyle(el).backgroundColor));
  expect(new Set(fills).size).toBe(1);
  await capture(page,"FR");
});

test("a long case scrolls independently of grading on a phone and tablet",async ({page}) => {
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.setViewportSize({width:390,height:844});
  await page.goto("/study/flashcards");
  await page.getByRole("button",{name:/^IBS ·/}).click();
  await page.getByRole("button",{name:"Show answer"}).click();
  const answer=page.locator("#study-answer");
  await expect(answer).toContainText("Recommendation");
  await expect(answer).toHaveCSS("animation-name","none");
  const grade=page.getByRole("button",{name:"Easy",exact:true});
  for (const [width,height] of [[390,844],[820,1000],[320,568]]) {
    await page.setViewportSize({width,height});
    const scroll=page.locator(".recall-scroll");
    await scroll.evaluate(el=>el.scrollTop=0);
    await expect(grade).toBeInViewport({ratio:1});
    const initial=await grade.boundingBox();
    await capture(page,"IBS-"+width);
    await scroll.evaluate(el=>el.scrollTop=el.scrollHeight);
    expect(await scroll.evaluate(el=>el.scrollTop)).toBeGreaterThan(0);
    expect((await grade.boundingBox()).y).toBe(initial.y);
    expect(await scroll.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
  }
});

test("mobile note preview is opt-in and returns focus on Escape",async ({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto("/study/notes");
  const trigger=page.getByRole("button",{name:"Show details for Audit sampling"});
  await trigger.click();
  const dialog=page.getByRole("dialog",{name:"Document details"});
  await expect(dialog.locator("canvas")).toHaveCount(0);
  await dialog.getByRole("button",{name:"Preview page 2"}).click();
  await expect(dialog.getByRole("img",{name:"PDF preview, page 2"})).toBeVisible();
  await capture(page,"sheet");
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await trigger.click();
  await page.setViewportSize({width:1280,height:800});
  await expect(dialog).toHaveCount(0);
  await page.getByRole("button",{name:/^Audit ·/}).click();
  await page.getByRole("button",{name:"Preview page 2"}).click();
  await expect(page.getByRole("img",{name:"PDF preview, page 2"})).toBeVisible();
  await capture(page,"notes");
});

test("plain paper persists in dark mode without resetting subject filters",async({page})=>{
  await page.addInitScript(()=>localStorage.setItem("study-atlas-theme","dark"));
  await page.goto("/account");
  await page.getByRole("button",{name:"Plain",exact:true}).click();
  await page.goto("/study/flashcards");
  await page.getByRole("button",{name:/^AFM ·/}).click();
  await expect(page.locator("html")).toHaveAttribute("data-paper","plain");
  await expect(page.locator(".recall-paper")).toHaveAttribute("data-subject","afm");
  await expect(page.locator(".atlas-desk")).toHaveCSS("background-color","rgb(32, 32, 35)");
  await capture(page,"dark");
});

test("navigation and subject changes move just the highlight and respect reduced motion", async ({page}) => {
  await page.addInitScript(() => {
    const animate = Element.prototype.animate;
    window.indicators = [];
    Element.prototype.animate = function(frames, options) {
      if (options?.pseudoElement === "::before") window.indicators.push(this.innerText);
      return animate.call(this, frames, options);
    };
  });
  await page.goto("/");
  await page.getByRole("link", {name:"Cards",exact:true}).click();
  await page.getByRole("button",{name:/^FR ·/}).click();
  await page.getByRole("button",{name:/^Audit ·/}).click();
  expect(await page.evaluate(()=>window.indicators)).toEqual(["Cards","Audit"]);
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.getByRole("button",{name:/^FR ·/}).click();
  expect(await page.evaluate(()=>window.indicators)).toHaveLength(2);
});

test("Analysis shares the More selection and keeps the floating clock compact", async ({page}) => {
  await page.goto("/analysis");
  const timer = page.getByRole("complementary", {name: "Quick focus"});
  await timer.getByRole("button", {name: "Expand focus timer"}).press("Enter");
  await timer.getByRole("button", {name: "Start timer"}).press("Enter");
  await timer.getByRole("button", {name: "Pause timer"}).press("Enter");
  await expect(timer.getByRole("button", {name: "Resume timer"})).toBeVisible();
  expect((await timer.boundingBox()).width).toBeLessThan(130);
  const more = page.locator(".folio-more-trigger[data-active=true]");
  const selections = page.locator(".view-switch [aria-current=page]");
  await expect(selections).toHaveCount(2);
  for (const selected of await selections.all()) {
    for (const property of ["background-color", "border-radius", "box-shadow"]) {
      await expect(selected).toHaveCSS(property, await more.evaluate(
        (el, key) => getComputedStyle(el).getPropertyValue(key), property
      ));
    }
  }
});
