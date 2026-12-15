import { test, expect } from "@playwright/test";
import { fixtureURL, otherFolder, pdfId, samplePdf } from "./notes-fixture.mjs";

async function signIn(context, baseURL, token = "student-fixture") {
  await context.addCookies([{ name: "study_atlas_supabase_access", value: token, url: baseURL }]);
}

function library(page, mobile) {
  return mobile ? page.getByRole("dialog", { name: "Note folders" })
    : page.getByRole("complementary", { name: "Note folders" });
}

async function openFolders(page, mobile) {
  if (mobile || !await library(page, false).isVisible()) {
    await page.getByRole("button", { name: "Folders", exact: true }).click();
  }
  return library(page, mobile);
}

async function addFolder(pane, name) {
  if (!(await pane.getByRole("textbox", { name: "Folder name" }).isVisible())) {
    await pane.getByText("New folder", { exact: true }).click();
  }
  await pane.getByRole("textbox", { name: "Folder name" }).fill(name);
  await pane.getByRole("button", { name: "Create folder" }).click();
  await expect(pane.getByRole("button", { name, exact: true })).toBeVisible();
}

async function draw(page, mobile) {
  const surface = page.locator("[data-ink-busy] canvas + svg, .note-paper + svg");
  const rect = await surface.boundingBox();
  if (mobile) {
    const cdp = await page.context().newCDPSession(page);
    try {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: rect.x + 28, y: rect.y + 24 }] });
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: rect.x + 54, y: rect.y + 52 }] });
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      return;
    } finally {
      await cdp.detach();
    }
  }
  await page.mouse.move(rect.x + 28, rect.y + 24);
  await page.mouse.down();
  await page.mouse.move(rect.x + 54, rect.y + 52, { steps: 4 });
  await page.mouse.up();
}

function strokes(page) {
  return page.locator("[data-ink-busy] svg polyline[points]:not([points=''])");
}

async function saved(page) {
  await expect(page.locator("[data-ink-busy]").getByRole("status")).toHaveText("Saved");
}

for (const [device, width, height, dark] of [
  ["phone", 390, 844, false], ["tablet", 820, 1180, true], ["laptop", 1366, 768, false],
  ["phone dark", 390, 844, true], ["tablet light", 820, 1180, false], ["laptop dark", 1366, 768, true],
]) {
  test(`Notes workspace on ${device}`, async ({ browser, page, context, request, baseURL }) => {
    await request.post(fixtureURL + "/reset");
    await signIn(context, baseURL);
    await page.setViewportSize({ width, height });
    await page.addInitScript((theme) => localStorage.setItem("study-atlas-theme", theme), dark ? "dark" : "light");
    const mobile = width < 768;
    const drawer = library(page, mobile);
    const tabBar = page.getByRole("navigation", { name: "Open notes" });
    await page.goto("/study/notes");
    await page.getByRole("button", { name: "Necessary only" }).click();
    await expect(page.getByRole("button", { name: dark ? "Switch to light mode" : "Switch to dark mode" })).toBeVisible();
    await expect(page.getByRole("button", { name: /Add Note/ })).toHaveCount(1);
    const appNav = page.getByRole("navigation", { name: "Primary navigation" });
    await expect(appNav).toBeHidden();
    await page.getByRole("button", { name: "Study Atlas navigation" }).click();
    await expect(appNav).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(appNav).toBeHidden();
    await expect(page.getByText(/Live Activity|Generated|Lecture Files/i)).toHaveCount(0);

    await test.step("5.1 and 5.2 existing files, marks and PDF import", async () => {
      let pane = await openFolders(page, mobile);
      await pane.getByRole("link", { name: "Existing notebook", exact: true }).click();
      await expect(page.getByText(/Preserved notebook content/)).toBeVisible();
      pane = await openFolders(page, mobile);
      await pane.getByRole("link", { name: "Existing file", exact: true }).click();
      await expect(page.getByText("Existing file contents")).toBeVisible();
      pane = await openFolders(page, mobile);
      await pane.getByRole("link", { name: "Existing PDF", exact: true }).click();
      await expect(page.getByRole("heading", { name: "Existing PDF", exact: true })).toBeVisible();
      await saved(page);
      await expect(strokes(page)).toHaveCount(1);
      await expect(page.locator("footer")).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width + 1);
      await page.getByRole("button", { name: /Add Note/ }).click();
      await page.getByRole("button", { name: "Upload PDF" }).click();
      await page.getByLabel("PDF file").setInputFiles({ name: "Import.pdf", mimeType: "application/pdf", buffer: samplePdf() });
      await page.getByRole("button", { name: "Add PDF", exact: true }).click();
      await expect(page.getByText("PDF added.")).toBeVisible();
      await page.keyboard.press("Escape");
    });

    await test.step("5.3 folder collapse, search, keyboard and stable moves", async () => {
      let pane = await openFolders(page, mobile);
      if (!mobile) {
        const toggle = page.getByRole("button", { name: "Folders", exact: true });
        await toggle.press("Enter");
        await expect(pane).not.toBeVisible();
        await toggle.press("Enter");
      }
      await pane.getByRole("link", { name: "Import.pdf", exact: true }).click();
      await expect(page.getByRole("heading", { name: "Import.pdf", exact: true })).toBeVisible();
      await saved(page);
      await expect(page.getByLabel("Page", { exact: true }).locator("option")).toHaveCount(2);
      pane = await openFolders(page, mobile);
      await pane.getByRole("link", { name: "Existing PDF", exact: true }).click();
      await expect(page.getByRole("heading", { name: "Existing PDF", exact: true })).toBeVisible();
      await saved(page);
      pane = await openFolders(page, mobile);
      await addFolder(pane, "Audit");
      await addFolder(pane, "Working papers");
      const collapse = pane.getByRole("button", { name: "Collapse Audit" });
      await collapse.focus();
      await page.keyboard.press("Enter");
      await expect(pane.getByRole("button", { name: "Working papers" })).toHaveCount(0);
      await pane.getByRole("button", { name: "Expand Audit" }).press("Space");
      await pane.getByRole("searchbox").fill("Existing PDF");
      await expect(pane.getByRole("link", { name: "Import.pdf" })).toHaveCount(0);
      await pane.getByRole("searchbox").fill("Working papers");
      await expect(pane.getByRole("button", { name: "Working papers", exact: true })).toBeVisible();
      await expect(pane.getByRole("link", { name: "Existing PDF", exact: true })).toHaveCount(0);
      await pane.getByRole("searchbox").clear();
      await pane.getByLabel("Move note to").selectOption({ label: "Working papers" });
      await pane.getByRole("button", { name: "Move", exact: true }).click();
      await expect(pane.getByText("Note moved.")).toBeVisible();
      await expect(page).toHaveURL(new RegExp(pdfId + "$"));
      if (mobile) {
        await page.keyboard.press("Escape");
        await expect(drawer).not.toBeVisible();
      }
      await expect(strokes(page)).toHaveCount(1);
    });

    await test.step("5.4 and 5.5 new note, undo, reload and paper styles", async () => {
      await page.getByRole("button", { name: /Add Note/ }).click();
      await page.getByLabel("New note title").fill("Ink sample");
      await page.getByRole("button", { name: "New Note", exact: true }).click();
      await expect(page.getByRole("heading", { name: "Ink sample" })).toBeVisible();
      await saved(page);
      await draw(page, mobile);
      await saved(page);
      await expect(strokes(page)).toHaveCount(1);
      const points = await strokes(page).first().getAttribute("points");
      for (const background of ["ruled", "dotted", "blank", "grid"]) {
        await page.getByLabel("Page background").selectOption(background);
        await expect(page.locator(".note-paper")).toHaveAttribute("data-background", background);
        await expect(strokes(page).first()).toHaveAttribute("points", points);
      }
      await page.reload();
      await saved(page);
      await expect(page.locator(".note-paper")).toHaveAttribute("data-background", "grid");
      await expect(drawer).toBeHidden();
      const paper = await page.locator(".note-paper").boundingBox();
      expect(paper.y).toBeLessThan(mobile ? 215 : 175);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width + 1);
      await expect(strokes(page).first()).toHaveAttribute("points", points);
      await page.getByRole("button", { name: "Undo", exact: true }).click();
      await saved(page);
      await page.reload();
      await saved(page);
      await expect(strokes(page)).toHaveCount(0);
      const pane = await openFolders(page, mobile);
      await pane.getByRole("button", { name: "Collapse Working papers" }).click();
      await expect(pane.getByRole("link", { name: "Ink sample" })).toHaveCount(0);
      await pane.getByRole("button", { name: "Expand Working papers" }).click();
      await expect(pane.getByRole("link", { name: "Ink sample" })).toBeVisible();
      await pane.getByRole("link", { name: "Existing PDF", exact: true }).click();
      await expect(page.getByRole("heading", { name: "Existing PDF", exact: true })).toBeVisible();
      await saved(page);
    });

    await test.step("5.6 and 5.7 tabs, separated drafts, and account resume", async () => {
      await tabBar.getByRole("link", { name: "Ink sample", exact: true }).click();
      await expect(page.getByRole("heading", { name: "Ink sample", exact: true })).toBeVisible();
      await saved(page);
      await page.route("**/api/reader", (route) => route.request().postDataJSON().action === "save"
        ? route.fulfill({ status: 503, json: { error: "Temporary fixture outage" } })
        : route.continue());
      await draw(page, mobile);
      await expect(page.locator("[data-ink-busy]").getByRole("status")).toHaveText(/Save pending/);
      const pdfTab = tabBar.getByRole("link", { name: "Existing PDF", exact: true });
      await expect(pdfTab).toBeVisible();
      await pdfTab.click();
      await expect(page.getByRole("heading", { name: "Existing PDF", exact: true })).toBeVisible();
      await saved(page);
      await expect(strokes(page)).toHaveCount(1);
      await page.unroute("**/api/reader");
      await tabBar.getByRole("link", { name: "Ink sample", exact: true }).click();
      await expect(page.getByRole("heading", { name: "Ink sample", exact: true })).toBeVisible();
      await saved(page);
      await expect(strokes(page)).toHaveCount(1);
      await tabBar.getByRole("link", { name: "Close Ink sample" }).click();
      await expect(page.getByRole("heading", { name: "Existing PDF", exact: true })).toBeVisible();
      await saved(page);
      const position = page.waitForResponse((response) => {
        const body = response.request().postData();
        return response.url().endsWith("/api/reader") && body?.includes('"action":"position"') && body.includes('"page":2') && response.ok();
      });
      await page.getByRole("button", { name: "Next", exact: true }).click();
      await position;
      const fresh = await browser.newContext({ baseURL });
      try {
        await signIn(fresh, baseURL);
        const newPage = await fresh.newPage();
        await newPage.goto("/study/notes");
        await expect(newPage).toHaveURL(new RegExp(pdfId + "\\?page=2$"));
        await expect(newPage.getByLabel("Page", { exact: true })).toHaveValue("2");
      } finally {
        await fresh.close();
      }
    });
  });
}

test("Notes ownership applies to folders, files and resume", async ({ page, request, context, baseURL }) => {
  const reset = await request.post(fixtureURL + "/reset");
  const { owner } = await reset.json();
  await signIn(context, baseURL);
  const move = await page.request.post("/api/reader", {
    data: { action: "move", id: pdfId, type: "reader", folderId: otherFolder },
  });
  expect(move.status()).toBe(404);
  const position = await page.request.post("/api/reader", {
    data: { action: "position", id: pdfId, type: "reader", page: 2 },
  });
  expect(position.ok()).toBeTruthy();
  await signIn(context, baseURL, "second-fixture");
  const resume = await page.goto("/study/notes");
  expect(resume.status()).toBe(200);
  await expect(page).toHaveURL(/\/study\/notes$/);
  const privateDoc = await page.request.post("/api/reader", {
    data: { action: "load", id: pdfId, page: 1 },
  });
  expect(privateDoc.status()).toBe(404);
  const wrongAccount = await page.request.post("/api/reader", {
    headers: { "X-Study-Owner": owner }, data: { action: "load", id: pdfId, page: 1 },
  });
  expect(wrongAccount.status()).toBe(403);
});

test("one drag erases multiple strokes, precision splits ink, and undo restores the gesture", async ({ page, context, request, baseURL }) => {
  await request.post(fixtureURL + "/reset");
  await signIn(context, baseURL);
  await page.goto("/study/notes/" + pdfId);
  await page.getByRole("button", { name: "Necessary only" }).click();
  await saved(page);
  const sheet = page.locator("[data-ink-busy] canvas + svg");
  const rect = await sheet.boundingBox();
  const move = (x, y) => page.mouse.move(rect.x + x, rect.y + y);
  const button = (name) => page.getByRole("button", { name, exact: true });
  for (const y of [80, 150]) {
    await move(300, y);
    await page.mouse.down();
    await move(550, y);
    await page.mouse.up();
  }
  await saved(page);
  await expect(strokes(page)).toHaveCount(3);
  await button("Eraser").click();
  await sheet.evaluate((element) => {
    element.addEventListener("pointerdown", (event) => {
      element.dataset.testPointer = String(event.pointerId);
    }, { once: true });
  });
  await move(400, 80);
  await page.mouse.down();
  await expect(strokes(page)).toHaveCount(2);
  await sheet.dispatchEvent("pointercancel", { pointerId: Number(await sheet.getAttribute("data-test-pointer")) });
  await page.mouse.up();
  await expect(strokes(page)).toHaveCount(3);
  await move(400, 40);
  await page.mouse.down();
  await move(400, 110);
  await expect(strokes(page)).toHaveCount(2);
  await move(400, 190);
  await expect(strokes(page)).toHaveCount(1);
  await page.mouse.up();
  await saved(page);
  await button("Undo").click();
  await expect(strokes(page)).toHaveCount(3);
  await saved(page);
  await button("Precision").click();
  await move(400, 40);
  await page.mouse.down();
  await move(400, 190);
  await page.mouse.up();
  await expect(strokes(page)).toHaveCount(5);
  await saved(page);
  await button("Undo").click();
  await expect(strokes(page)).toHaveCount(3);
  await saved(page);
  await button("Redo").click();
  await saved(page);
  await page.reload();
  await saved(page);
  await expect(strokes(page)).toHaveCount(5);
});

test("pen barrel cycles three pen colours and eraser once per click from the selected preset", async ({ page, context, request, baseURL }) => {
  await request.post(fixtureURL + "/reset");
  await signIn(context, baseURL);
  await page.goto("/study/notes/" + pdfId);
  await page.getByRole("button", { name: "Necessary only" }).click();
  await saved(page);
  const sheet = page.locator("[data-ink-busy] canvas + svg");
  const rect = await sheet.boundingBox();
  const pen = page.getByRole("button", { name: "Pen", exact: true });
  const eraser = page.getByRole("button", { name: "Eraser", exact: true });
  const event = {
    pointerType: "pen", pointerId: 8, button: 2, buttons: 2,
    clientX: rect.x + rect.width * 0.1, clientY: rect.y + rect.height * 0.1,
  };
  const colour = (number) => page.getByRole("button", { name: `Colour ${number}`, exact: true });
  async function clickBarrel() {
    await sheet.dispatchEvent("pointerdown", event);
    await sheet.dispatchEvent("pointermove", { ...event, button: -1 });
    await sheet.dispatchEvent("pointerup", { ...event, buttons: 0 });
  }

  await colour(1).click();
  const hover = buttons => sheet.dispatchEvent("pointermove", { ...event, button: -1, buttons });
  await hover(0);
  for (const next of [colour(2), colour(3), eraser, colour(1)]) {
    await hover(1);
    await hover(1);
    await hover(0);
    await expect(next).toHaveAttribute("aria-pressed", "true");
  }
  await expect(strokes(page)).toHaveCount(1);
  await clickBarrel();
  await expect(colour(2)).toHaveAttribute("aria-pressed", "true");
  await sheet.dispatchEvent("pointermove", event);
  await sheet.dispatchEvent("pointermove", { ...event, buttons: 0 });
  await expect(colour(3)).toHaveAttribute("aria-pressed", "true");
  await clickBarrel();
  await expect(eraser).toHaveAttribute("aria-pressed", "true");
  await sheet.dispatchEvent("pointerdown", { ...event, pointerType: "mouse" });
  await expect(eraser).toHaveAttribute("aria-pressed", "true");
  await clickBarrel();
  await expect(pen).toHaveAttribute("aria-pressed", "true");
  await expect(colour(1)).toHaveAttribute("aria-pressed", "true");
  await expect(strokes(page)).toHaveCount(1);

  await colour(3).click();
  await clickBarrel();
  await expect(eraser).toHaveAttribute("aria-pressed", "true");
  await pen.click();
  await expect(colour(3)).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Highlight", exact: true }).click();
  await clickBarrel();
  await expect(pen).toHaveAttribute("aria-pressed", "true");
  await expect(colour(1)).toHaveAttribute("aria-pressed", "true");
  await sheet.dispatchEvent("pointerup", { ...event, buttons: 0 });
  await expect(colour(2)).toHaveAttribute("aria-pressed", "true");
  await sheet.dispatchEvent("pointerdown", { ...event, button: 0, buttons: 3 });
  await sheet.dispatchEvent("pointerup", { ...event, button: 0, buttons: 0 });
  await expect(colour(3)).toHaveAttribute("aria-pressed", "true");
  await expect(strokes(page)).toHaveCount(1);
  const cycle = page.getByRole("button", { name: "Cycle pen colour and eraser" });
  await cycle.click();
  await expect(eraser).toHaveAttribute("aria-pressed", "true");
  await cycle.click();
  await expect(colour(1)).toHaveAttribute("aria-pressed", "true");
  const session = await context.newCDPSession(page);
  const penInput = (type, dx, button, buttons) => session.send("Input.dispatchMouseEvent", {
    type, pointerType: "pen", x: event.clientX + dx, y: event.clientY, button, buttons,
  });
  await penInput("mouseMoved", 0, "none", 0);
  await penInput("mousePressed", 0, "left", 1);
  await penInput("mouseMoved", 25, "left", 1);
  await penInput("mouseReleased", 25, "left", 0);
  await expect(colour(1)).toHaveAttribute("aria-pressed", "true");
  await expect(strokes(page)).toHaveCount(2);
  await saved(page);
  await expect(strokes(page).last()).toHaveAttribute("stroke", "#19212e");
});

test("pen test distinguishes ordinary contact from the side button", async ({ page }) => {
  await page.goto("/pen-test");
  const box = page.getByText("Waiting for pen");
  await box.click();
  await expect(page.getByText(/no side button yet/)).toBeVisible();
  await page.getByText(/no side button yet/).dispatchEvent("pointerdown", {
    pointerType: "pen", button: 0, buttons: 3,
  });
  await expect(page.getByText("Side button detected")).toBeVisible();
  await page.getByText("Reset test").click();
  await expect(box).toBeVisible();
});

test("Samsung hover click is distinct from pen writing", async ({ page }) => {
  await page.goto("/pen-test");
  const box = page.locator("div:has(> strong[role=status])");
  const send = (type, buttons, button = -1) => box.dispatchEvent(type, {
    pointerType: "pen", pointerId: 5, button, buttons,
  });
  await send("pointermove", 0);
  await send("pointerdown", 1, 0);
  await send("pointermove", 1);
  await send("pointerup", 0, 0);
  await send("pointermove", 0);
  await expect(box).toContainText("no side button yet");
  await send("pointermove", 1);
  await send("pointermove", 0);
  await expect(box).toContainText("Side button detected");
});
