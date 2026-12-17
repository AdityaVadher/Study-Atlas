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
    await expect(appNav).toBeVisible();
    await expect(page.getByRole("navigation",{name:"Folder path"})).toBeVisible();
    await expect(page.getByText(/Live Activity|Generated|Lecture Files/i)).toHaveCount(0);

    await test.step("5.1 and 5.2 existing files, marks and PDF import", async () => {
      await page.getByRole("link", { name: "Existing notebook", exact: true }).click();
      await expect(appNav).toBeHidden();
      await expect(page.getByText(/Preserved notebook content/)).toBeVisible();
      let pane = await openFolders(page, mobile);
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
      await page.getByRole("link", {name: "Back to notes"}).click();
      await expect(page.getByRole("heading", {name: "Ink sample", exact:true})).toBeVisible();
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
        await expect(newPage).toHaveURL(/\/study\/notes$/);
        await newPage.getByRole("button",{name:"Necessary only"}).click();
        await newPage.getByRole("link",{name:/Continue.*Existing PDF.*Page 2/}).click();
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
  await button("Precision eraser").click();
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

test("pen barrel clicks cycle three pen colours and holding it erases until released", async ({ page, context, request, baseURL }) => {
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
  // Tab S9 hover press: 0 → 1 → 0 moves count as one click.
  const hover = buttons => sheet.dispatchEvent("pointermove", { ...event, button: -1, buttons });
  await hover(0);
  for (const next of [colour(2), colour(3), colour(1)]) {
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
  await expect(colour(1)).toHaveAttribute("aria-pressed", "true");

  // Holding the barrel switches to the eraser; letting go returns to the same pen.
  await colour(3).click();
  await sheet.dispatchEvent("pointermove", event);
  await expect(eraser).toHaveAttribute("aria-pressed", "true", { timeout: 2000 });
  await sheet.dispatchEvent("pointermove", { ...event, buttons: 0 });
  await expect(pen).toHaveAttribute("aria-pressed", "true");
  await expect(colour(3)).toHaveAttribute("aria-pressed", "true");

  // From the highlighter, a click goes to the pen at its current colour; a hold returns to the highlighter.
  const highlight = page.getByRole("button", { name: "Highlight", exact: true });
  await highlight.click();
  await clickBarrel();
  await expect(pen).toHaveAttribute("aria-pressed", "true");
  await expect(colour(3)).toHaveAttribute("aria-pressed", "true");
  await highlight.click();
  await sheet.dispatchEvent("pointermove", event);
  await expect(eraser).toHaveAttribute("aria-pressed", "true", { timeout: 2000 });
  await sheet.dispatchEvent("pointermove", { ...event, buttons: 0 });
  await expect(highlight).toHaveAttribute("aria-pressed", "true");
  await pen.click();
  await sheet.dispatchEvent("pointerup", { ...event, buttons: 0 });
  await expect(colour(1)).toHaveAttribute("aria-pressed", "true");
  await sheet.dispatchEvent("pointerdown", { ...event, button: 0, buttons: 3 });
  await sheet.dispatchEvent("pointerup", { ...event, button: 0, buttons: 0 });
  await expect(colour(2)).toHaveAttribute("aria-pressed", "true");
  await expect(strokes(page)).toHaveCount(1);
  const cycle = page.getByRole("button", { name: "Cycle pen colour" });
  await cycle.click();
  await expect(colour(3)).toHaveAttribute("aria-pressed", "true");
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

test("lasso edits are undoable and persist across reload", async ({page,request,context,baseURL}) => {
  await request.post(fixtureURL + "/reset");
  await signIn(context, baseURL);
  await page.goto("/study/notes/" + pdfId);
  await page.getByRole("button", { name: "Necessary only" }).click();
  await saved(page);
  const sheet = page.locator("[data-ink-busy] canvas + svg");
  const r = await sheet.boundingBox();
  const move = (x,y) => page.mouse.move(r.x+x, r.y+y);
  const click = name => page.getByRole("button",{name,exact:true}).click();
  async function drag(start,...rest) {
    await move(...start);
    await page.mouse.down();
    for (const point of rest) await move(...point);
    await page.mouse.up();
  }
  await drag([300,80],[440,100]);
  const points = () => strokes(page).last().getAttribute("points");
  const before = await points();
  await click("Lasso");
  await drag([270,55],[470,55],[470,120],[270,120],[270,55]);
  await expect(page.getByText("1 selected",{exact:true})).toBeVisible();
  await drag([370,90],[380,160]);
  const moved = await points();
  expect(moved).not.toBe(before);
  await click("Enlarge selection");
  const resized = await points();
  expect(resized).not.toBe(moved);
  await click("Copy selection");
  await expect(strokes(page)).toHaveCount(3);
  await click("Delete selection");
  await expect(strokes(page)).toHaveCount(2);
  await saved(page);
  for (const count of [3,2,2,2]) {
    await click("Undo");
    await expect(strokes(page)).toHaveCount(count);
  }
  expect(await points()).toBe(before);
  for (let i=0;i<4;i++) await click("Redo");
  await saved(page);
  await page.reload();
  await saved(page);
  await expect(strokes(page)).toHaveCount(2);
  expect(await points()).toBe(resized);
});

test("ink options persist favourites and shapes alongside legacy PDF ink", async ({page,context,request,baseURL}) => {
  await request.post(fixtureURL+"/reset");
  await signIn(context,baseURL);
  await page.setViewportSize({width:820,height:1180});
  await page.goto("/study/notes/"+pdfId);
  await page.getByRole("button",{name:"Necessary only"}).click();
  await saved(page);
  const button = name => page.getByRole("button",{name,exact:true});
  const options = () => button("Ink options").click();
  const original = await strokes(page).first().getAttribute("points");
  await button("Colour 3").click();
  await button("Bold stroke").click();
  await options();
  await button("Save favourite").click();
  await button("Rectangle").click();
  await draw(page,false);
  await saved(page);
  expect((await strokes(page).last().getAttribute("points")).split(" ")).toHaveLength(5);
  await button("Colour 1").click();
  await button("Fine stroke").click();
  await page.reload();
  await saved(page);
  await options();
  await button("Favourite 1").click();
  await expect(button("Bold stroke")).toHaveAttribute("aria-pressed","true");
  await expect(button("Colour 3")).toHaveAttribute("aria-pressed","true");
  for (const [name,count] of [["Ellipse",65],["Line",2]]) {
    await options();
    await button(name).click();
    await draw(page,false);
    expect((await strokes(page).last().getAttribute("points")).split(" ")).toHaveLength(count);
  }
  await saved(page);
  await page.reload();
  await saved(page);
  await expect(strokes(page)).toHaveCount(4);
  await expect(strokes(page).first()).toHaveAttribute("points",original);
  await expect(strokes(page).first()).toHaveAttribute("stroke","#003e91");
  await expect(strokes(page).first()).toHaveAttribute("stroke-width","2.4");
});

test("two fingers navigate without ink and a pen takes priority over palm contact", async ({page,context,request,baseURL}) => {
  await request.post(fixtureURL+"/reset");
  await signIn(context,baseURL);
  await page.setViewportSize({width:820,height:900});
  await page.goto("/study/notes");
  await page.getByRole("button",{name:"Necessary only"}).click();
  await page.getByRole("button",{name:/Add Note/}).click();
  await page.getByLabel("New note title").fill("Gestures");
  await page.getByRole("button",{name:"New Note",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Gestures"})).toBeVisible();
  await saved(page);
  const sheet = page.locator(".note-paper + svg");
  const r = await sheet.boundingBox();
  const cdp = await context.newCDPSession(page);
  const touch = (type,...points) => cdp.send("Input.dispatchTouchEvent", {type,touchPoints:points.map(([x,y,radiusX=1],id) => ({x:r.x+x,y:r.y+y,id,radiusX}))});
  await touch("touchStart",[120,230],[220,230]);
  await touch("touchMove",[90,190],[250,190]);
  await touch("touchEnd");
  await expect.poll(async () => Number(await page.getByLabel("Zoom",{exact:true}).inputValue())).toBeGreaterThan(120);
  await expect.poll(() => page.locator(".note-desk").evaluate(e=>e.scrollTop)).toBeGreaterThan(0);
  await expect(strokes(page)).toHaveCount(0);
  await touch("touchStart",[100,100,40]);
  await touch("touchEnd");
  await expect(strokes(page)).toHaveCount(0);
  const pen = (type,x,force) => cdp.send("Input.dispatchMouseEvent", {
    type, x:r.x+x,y:r.y+100,pointerType:"pen",button:"left",buttons:force?1:0,force,
  });
  await touch("touchStart",[100,110]);
  for (const force of [.2,.9]) {
    await pen("mousePressed",160,force);
    await pen("mouseMoved",200,force);
    await pen("mouseReleased",200,0);
  }
  await touch("touchEnd");
  await saved(page);
  await expect(strokes(page)).toHaveCount(2);
  const widths = await strokes(page).evaluateAll(nodes=>nodes.map(n=>Number(n.getAttribute("stroke-width"))));
  expect(widths[1]).toBeGreaterThan(widths[0]);
  await page.getByRole("button",{name:"Ink options"}).click();
  await page.getByLabel("Ignore finger drawing").check();
  await page.keyboard.press("Escape");
  await page.reload();
  await saved(page);
  await draw(page,true);
  await expect(strokes(page)).toHaveCount(2);
});

test("central navigation exposes Home without competing with Back to notes", async ({page,context,request,baseURL}) => {
  await request.post(fixtureURL + "/reset");
  await signIn(context, baseURL);
  await page.addInitScript(() => {
    localStorage.setItem("study-atlas-nav-order", JSON.stringify(["calendar","study","analysis","course-track","mapping","ai-studio","settings","account"]));
  });
  await page.goto("/study/notes/" + pdfId);
  await page.getByRole("button", { name: "Necessary only" }).click();
  await saved(page);
  const exit = page.getByRole("link", {name:"Back to notes"});
  const nav = page.getByRole("navigation", {name:"Primary navigation"});
  for (const width of [360,390,800,1366,1728]) {
    await page.setViewportSize({width,height:840});
    await expect(exit).toBeInViewport({ratio:1});
    await page.getByRole("button",{name:"Study Atlas navigation"}).click();
    await expect(nav.getByRole("link")).toHaveCount(5);
    await expect(nav.getByRole("link").first()).toHaveText("Calendar");
    await expect(nav.locator("[aria-current]")).toHaveText("Notes");
    await expect(nav.locator("[aria-current]")).toBeInViewport();
    await expect(page.getByRole("navigation",{name:"Section navigation"})).toHaveCount(0);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width+1);
    await nav.getByRole("button", { name: "More destinations" }).click();
    await expect(nav.getByRole("link")).toHaveCount(9);
    await expect(nav.getByRole("link", { name: "Today", exact: true })).toBeInViewport();
    await page.keyboard.press("Escape");
    await expect(nav.getByRole("button", { name: "More destinations" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(nav).toBeHidden();
  }
  await page.getByRole("button",{name:"Study Atlas navigation"}).click();
  await nav.getByRole("button", { name: "More destinations" }).click();
  await nav.getByRole("link", { name: "Today", exact: true }).click();
  await expect(page).toHaveURL(baseURL + "/", {timeout:15000});
  await expect(nav.getByRole("button", { name: /More destinations, current page: Today/ })).toBeVisible();
  await nav.getByRole("link",{name:"Cards",exact:true}).click();
  await expect(nav.locator("[aria-current]")).toHaveText("Cards",{timeout:15000});
  await expect(page.getByRole("navigation",{name:"Section navigation"})).toHaveCount(0);
  await expect(nav.getByRole("link",{name:"Past Year Mapping"})).toHaveCount(0);
  for (const route of ["/course-track/mapping", "/study/past-papers"]) {
    expect((await request.get(route,{maxRedirects:0})).status()).toBe(404);
  }
});

test("Profile settings save targets and device preferences and apply them in Notes", async ({page,context,request,baseURL}) => {
  await request.post(fixtureURL+"/reset");
  await signIn(context,baseURL);
  await page.setViewportSize({width:390,height:844});
  await page.goto("/settings");
  await expect(page).toHaveURL(/\/account#settings$/);
  const button = name => page.getByRole("button",{name,exact:true});
  await button("Necessary only").click();
  await button("Dark").click();
  await button("Compact").click();
  await page.getByRole("switch",{name:"Ignore finger drawing"}).check();
  await page.getByRole("switch",{name:"Show idle focus timer"}).uncheck();
  await page.getByText("Navigation order",{exact:true}).click();
  await button("Move Notes up").click();
  await page.getByRole("spinbutton",{name:/Daily focus/}).fill("75");
  await button("Save targets").click();
  await expect(page.getByText("Targets saved",{exact:true})).toBeVisible();
  await page.reload();
  await expect(button("Dark")).toHaveAttribute("aria-pressed","true");
  await expect(button("Compact")).toHaveAttribute("aria-pressed","true");
  await expect(page.getByRole("spinbutton",{name:/Daily focus/})).toHaveValue("75");
  await expect(page.getByRole("switch",{name:"Show idle focus timer"})).not.toBeChecked();
  const nav = page.getByRole("navigation",{name:"Primary navigation"});
  await expect(nav.getByRole("link").first()).toHaveText("Notes");
  await nav.getByRole("button", { name: "More destinations" }).click();
  await expect(nav.getByRole("link")).toHaveCount(9);
  await page.keyboard.press("Escape");
  await button("Light").click();
  await expect(page.locator("html")).not.toHaveAttribute("data-theme","dark");
  await page.goto("/study/notes/"+pdfId);
  await saved(page);
  await button("Ink options").click();
  await expect(page.getByLabel("Ignore finger drawing")).toBeChecked();
  await expect(page.getByRole("complementary",{name:"Quick focus"})).toBeVisible();
});

test("study pages fit an ivory phone and dark tablet", async ({page,context,request,baseURL}) => {
  await request.post(fixtureURL+"/reset");
  await signIn(context,baseURL);
  await page.goto("/account");
  await page.getByRole("button",{name:"Necessary only"}).click();
  for (const width of [390,820]) {
    await page.setViewportSize({width,height:844});
    await page.goto("/account");
    await page.getByRole("button",{name: width===390 ? "Light":"Dark",exact:true}).click();
    for (const path of ["/account","/","/analysis","/analysis?view=activity","/study/flashcards","/study/focus","/calendar","/course-track","/study/files","/ai-studio"]) {
      await page.goto(path);
      await expect(page.getByRole("navigation",{name:"Primary navigation"})).toBeVisible();
      expect(await page.evaluate(()=>document.documentElement.scrollWidth),path).toBeLessThanOrEqual(width+1);
      if (path === "/study/flashcards") await expect(page.getByLabel("Question",{exact:true})).toBeVisible();
      if (path === "/study/focus") {
        await page.getByRole("button",{name:/Deep Work/}).click();
        await expect(page.getByText("50:00",{exact:true})).toBeVisible();
      }
    }
  }
});

test("populated library opens a review and reveals an answer",async ({page,context,request,baseURL})=>{
  await request.post(fixtureURL+"/reset?cards=1");
  await signIn(context,baseURL);
  await page.goto("/study/flashcards");
  await page.getByRole("button",{name:"Necessary only"}).click();
  await expect(page.getByRole("button",{name:"Reveal card",exact:true})).toBeVisible();
  await page.getByRole("button",{name:"Review options",exact:true}).click();
  await page.getByRole("button",{name:"Manage cards",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Card library"})).toBeVisible();
  await expect(page.getByRole("button",{name:/What is one half/})).toBeVisible();
  await page.getByRole("button",{name:"Back to study",exact:true}).click();
  await expect(page.getByText("What is one half as a decimal?",{exact:true})).toBeVisible();
  await page.getByRole("button",{name:/Show answer/}).click();
  await expect(page.getByText("0.5",{exact:true})).toBeVisible();
  await page.goto("/analysis");
  await expect(page.getByRole("heading",{name:"Deck progress"})).toBeVisible();
  await page.getByRole("link",{name:/Review 1 card/}).click();
  await expect(page.getByRole("button",{name:"Reveal card"})).toBeVisible();
});

test("Notes opens a folder browser and keeps the active folder when returning from ink", async ({page,context,request,baseURL})=>{
  await request.post(fixtureURL+"/reset");
  await signIn(context,baseURL);
  await page.setViewportSize({width:390,height:844});
  await page.goto("/study/notes");
  const button = name => page.getByRole("button",{name,exact:true});
  await button("Necessary only").click();
  for (const name of ["Finance","Revision"]) {
    await button("New folder").click();
    await page.getByLabel("Folder name").fill(name);
    await button("Create folder").click();
    await expect(page.getByRole("navigation",{name:"Folder path"}).getByText(name)).toBeVisible();
  }
  await button("Add Note").click();
  await page.getByLabel("New note title").fill("Capital budgeting");
  await button("New Note").click();
  await saved(page);
  await page.getByRole("link",{name:"Back to notes"}).click();
  await expect(page.getByRole("link",{name:"Revision",exact:true})).toBeVisible();
  await expect(page.getByRole("link",{name:"Capital budgeting",exact:true})).toBeVisible();
  await page.getByText("My folders").click();
  await button("List view").click();
  await page.getByRole("link",{name:/Finance/}).click();
  await page.getByRole("link",{name:/Revision/}).click();
  const filter = page.getByLabel("Filter all notes and folders");
  await filter.fill("Revision");
  await expect(page.locator(".folder-grid")).toContainText("1 item · Finance");
  await filter.fill("no match");
  await expect(page.getByText("No matching folders or notes.")).toBeVisible();
  await button("Clear filter").click();
  await expect(filter).toHaveValue("");
  await expect(button("List view")).toHaveAttribute("aria-pressed", "true");
  await filter.fill("PDF");
  await expect(page.getByRole("link",{name:"Existing PDF",exact:true})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test("Daily work comes before optional charts, upload forms and course details",async ({page,context,request,baseURL})=>{
  await request.post(fixtureURL+"/reset?course=1");
  await signIn(context,baseURL);
  await page.setViewportSize({width:820,height:900});
  await page.goto("/");
  await page.getByRole("button",{name:"Necessary only"}).click();
  await expect(page.getByRole("heading",{name:"Today’s plan"})).toBeVisible();
  await page.getByLabel("Study task").fill("Review leases");
  const savedTask = page.waitForResponse(r => r.url().endsWith("/api/study-days"));
  await page.getByRole("button",{name:"Add task"}).click();
  expect((await savedTask).ok()).toBeTruthy();
  await expect(page.getByRole("checkbox",{name:"Review leases"})).toBeVisible({timeout:15000});
  await page.getByRole("link",{name:/Open notes/}).click();
  await expect(page.getByRole("navigation",{name:"Folder path"})).toBeVisible();
  await page.goto("/calendar");
  await expect(page.locator('[aria-current="date"]')).toBeInViewport();
  await expect(page.getByRole("checkbox",{name:"Review leases"})).toBeVisible({timeout:15000});
  const trends = page.getByRole("heading",{name:"Focus + Review Analysis"});
  await expect(trends).toBeHidden();
  await page.getByText("Focus and review trends",{exact:true}).click();
  await expect(trends).toBeVisible({timeout:15000});
  await expect(page).toHaveURL(/analysis.*view=activity/);
  await page.getByRole("link",{name:"Recall",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Recall",exact:true})).toBeVisible();
  await page.goto("/study/files");
  await expect(page.locator("#add-material")).not.toHaveAttribute("open");
  await page.getByText("Add material",{exact:true}).click();
  await expect(page.locator("#add-material")).toHaveAttribute("open");
  await page.goto("/course-track");
  await expect(page.locator("h4").filter({hasText:"Leases"})).toBeHidden();
  await page.getByText("Financial reporting",{exact:true}).click();
  await expect(page.locator("h4").filter({hasText:"Leases"})).toBeVisible();
  await page.getByText("Chapter heatmap",{exact:true}).click();
  await expect(page.getByTitle(/Financial reporting: Leases/)).toBeVisible();
  await page.goto("/study/focus");
  await page.getByText("Custom duration",{exact:true}).click();
  await expect(page.getByRole("button",{name:"Apply duration"})).toBeVisible();
});

test("Short pages anchor the footer and Library search has no focus box", async ({page,context,request,baseURL})=>{
  await request.post(fixtureURL+"/reset");
  await signIn(context,baseURL);
  await page.setViewportSize({width:1440,height:1000});
  await page.goto("/study/notes");
  await page.getByRole("button",{name:"Necessary only"}).click();
  const footer = page.getByRole("contentinfo");
  await expect(footer).toBeInViewport();
  const atBottom = async () => footer.evaluate(element =>
    Math.abs(element.getBoundingClientRect().bottom - window.innerHeight) <= 1);
  await expect.poll(atBottom).toBe(true);
  const search = page.getByRole("searchbox",{name:"Search study materials"});
  await page.getByRole("button", { name: "Open Library search" }).click();
  await expect(search).toBeFocused();
  await expect(search).toHaveCSS("outline-style","none");
  await expect.poll(atBottom).toBe(true);
  await search.fill("Existing notebook");
  await search.press("Enter");
  await expect(page).toHaveURL(/\/study\/files\?search=/);
  const header = page.getByRole("banner");
  await expect(header.getByRole("link",{name:"Settings",exact:true})).toHaveCount(0);
  await header.getByRole("link",{name:"Profile and settings"}).click();
  await expect(page.getByRole("heading",{name:"User profile"})).toBeVisible();
  await expect(page.getByRole("heading",{name:"Study targets"})).toBeVisible();
  await expect(page.getByRole("heading",{name:"Google Drive"})).toHaveCount(1);
  await expect(page.getByRole("contentinfo")).not.toBeInViewport();
});

test("Focus session follows a Calendar task into Notes, survives sleep and logs once",async ({page,context,request,baseURL})=>{
  await request.post(fixtureURL+"/reset");
  await signIn(context,baseURL);
  const task="Revise audit evidence";
  const button=name=>page.getByRole("button",{name,exact:true});
  const now=Date.now();
  await page.clock.setFixedTime(now-25*60000);
  await page.setViewportSize({width:1363,height:936});
  await page.goto("/calendar");
  await button("Necessary only").click();
  await page.getByLabel("Study task").fill(task);
  await button("Add task").click();
  await button("Focus on "+task).click({timeout:15000});
  await expect(page.getByRole("heading",{name:task})).toBeVisible();
  await button("Full focus").click();
  await expect(page.locator(".focus-clock")).toBeInViewport({ratio:1});
  await expect(button("Start focus")).toBeInViewport({ratio:1});
  await button("Start focus").click();
  await page.clock.setFixedTime(now-24*60000);
  await expect(page.locator(".focus-clock")).toHaveText("24:00");
  await page.keyboard.press("Escape");
  await expect(button("Pause")).toBeVisible();
  await button("Full focus").click();
  await button("Exit full focus").click();
  await page.getByRole("button",{name:/Deep Work/}).click();
  await expect(page.getByText(/Next session · 50/)).toBeVisible();
  await page.setViewportSize({width:820,height:1100});
  await page.goto("/study/notes");
  await page.getByRole("link",{name:"Existing notebook",exact:true}).click();
  const mini=page.getByRole("complementary",{name:"Quick focus"});
  await expect(mini).toContainText(task);
  await page.reload();
  await expect(mini).toContainText("24:00 remaining");
  const cdp=await context.newCDPSession(page);
  await cdp.send("Page.setWebLifecycleState",{state:"frozen"});
  await cdp.send("Page.setWebLifecycleState",{state:"active"});
  await page.clock.setFixedTime(now-18*60000);
  await expect(mini).toContainText("18:00 remaining");
  await mini.getByRole("link").click();
  await button("Pause").click();
  await button("End session").click();
  await expect(page.getByText(/Save 7 whole minutes/)).toBeVisible();
  await button("Cancel").click();
  await button("Resume").click();
  await page.clock.setFixedTime(now);
  await expect(page.getByText("25 minutes logged to "+task)).toBeVisible({timeout:15000});
  await expect(button("Mark task done")).toBeVisible();
  await button("Back to my plan").click();
  await expect(page.getByText("25 min focused on this task",{exact:true})).toBeVisible();
  await expect(page.getByRole("checkbox",{name:/Revise audit/})).not.toBeChecked();
  await page.goto("/analysis?view=activity");
  await expect(page.getByText("25 min",{exact:true}).first()).toBeVisible();
});

test("Focus session supports choosing, saving early, completing and skipping break",async ({page,context,request,baseURL})=>{
  await request.post(fixtureURL+"/reset");
  await signIn(context,baseURL);
  const button=name=>page.getByRole("button",{name,exact:true});
  const now=Date.now();
  await page.clock.setFixedTime(now-125000);
  await page.setViewportSize({width:800,height:1150});
  await page.goto("/");
  await button("Necessary only").click();
  await page.getByLabel("Study task").fill("Evidence");
  await button("Add task").click();
  await expect(button("Focus on Evidence")).toBeEnabled();
  await page.goto("/study/focus");
  await expect(page.getByRole("heading",{name:"Open focus"})).toBeVisible();
  await button("Choose a task").click();
  await page.getByRole("button",{name:/Evidence ·/}).click();
  await button("Start focus").click();
  await page.clock.setFixedTime(now);
  await button("End session").click();
  await button("Log 2 min and end").click();
  await expect(page.getByText("2 minutes logged to Evidence")).toBeVisible();
  await button("Mark task done").click();
  await expect(button("Task done")).toBeVisible();
  await button("Take a 5-minute break").click();
  await expect(page.getByText("On a break",{exact:true})).toBeVisible();
  await button("Skip break").click();
  await expect(button("Start focus")).toBeVisible();
  await page.goto("/calendar");
  await page.getByText("Completed (1)",{exact:true}).click();
  await expect(page.getByRole("checkbox",{name:/Evidence/})).toBeChecked();
  await expect(page.getByText("2 min focused")).toBeVisible();
});

test("workspace navigation keeps focus visible and shortcuts out of typed searches", async ({page,context,request,baseURL}) => {
  await request.post(fixtureURL + "/reset");
  await signIn(context, baseURL);
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.goto("/study/notes");
  await page.getByRole("button", {name:"Necessary only"}).click();
  const nav = page.getByRole("navigation",{name:"Primary navigation"});
  const search = page.getByRole("searchbox",{name:"Search study materials"});
  const current = nav.locator("[aria-current=page]");
  await expect(current).toHaveText("Notes");
  for (const width of [320,390,741,820,1340,1440,1728]) {
    await page.setViewportSize({width,height:850});
    await expect(current).toBeInViewport({ratio:1});
    expect(await page.getByRole("banner").evaluate(el=>el.scrollWidth-el.clientWidth), String(width)).toBeLessThanOrEqual(1);
  }
  await current.focus();
  await page.keyboard.press("Control+k");
  await expect(search).toBeFocused();
  await search.pressSequentially("FR / audit?");
  await expect(search).toHaveValue("FR / audit?");
  await expect(page.getByRole("dialog", {name:"Keyboard shortcuts"})).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(current).toBeFocused();
  await page.setViewportSize({width:360,height:850});
  const links = nav.getByRole("link");
  await links.first().focus();
  for (const link of (await links.all()).slice(1)) {
    await page.keyboard.press("Tab");
    await expect(link).toBeFocused();
    await expect(link).toBeInViewport({ratio:1});
  }
  await expect(links.last()).toHaveText("Cards");
  await page.keyboard.press("Tab");
  const more = nav.getByRole("button", { name: "More destinations" });
  await expect(more).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(links.last()).toHaveText("Ask AI");
  await page.keyboard.press("Tab");
  await expect(nav.getByRole("link", { name: "Calendar", exact: true })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(more).toBeFocused();
  const toggle = page.getByRole("button",{name:"Open Library search"});
  await toggle.click();
  await expect(search).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(toggle).toBeFocused();
  await expect(search).toBeHidden();
});

test("Flashcards distinguishes an empty library from an excluded queue", async ({page,context,request,baseURL}) => {
  await request.post(fixtureURL+"/reset");
  await signIn(context,baseURL);
  await page.setViewportSize({width:320,height:740});
  await page.goto("/study/flashcards");
  await page.getByRole("button",{name:"Necessary only"}).click();
  await page.getByRole("button",{name:"Back to study",exact:true}).click();
  await expect(page.getByText("No cards yet",{exact:true})).toBeVisible();
  await page.getByRole("button",{name:"Create or import cards"}).click();
  await expect(page.getByLabel("Question",{exact:true})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(321);
  await request.post(fixtureURL+"/reset?cards=1&scheduled=1");
  await page.reload();
  await page.getByRole("button",{name:"Review options",exact:true}).click();
  await page.getByRole("combobox",{name:"Subject",exact:true}).selectOption({label:"Geometry"},{timeout:5000});
  await page.getByRole("button",{name:"Done",exact:true}).click();
  await expect(page.getByText("No cards match these filters")).toBeVisible();
  await page.getByRole("button",{name:"Clear filters"}).click();
  await expect(page.getByRole("button",{name:"Reveal card"})).toHaveAccessibleDescription(/one half/);
  await page.getByRole("button",{name:"Reveal card"}).press("Space");
  await expect(page.getByRole("button",{name:"Answer shown"})).toHaveAccessibleDescription(/0\.5/);
});

test("Flashcards practice leaves the schedule unchanged and Analysis distinguishes 0% from no history",async ({page,context,request,baseURL})=>{
  await request.post(fixtureURL+"/reset?scheduled=1");
  await signIn(context,baseURL);
  const writes=[];
  page.on("request",req=>{if(req.url().includes("/api/review")) writes.push(req.url());});
  await page.goto("/study/flashcards");
  await page.getByRole("button",{name:"Necessary only"}).click();
  await expect(page.getByText("All caught up for now")).toBeVisible();
  await page.getByRole("button",{name:"Start practice"}).click();
  await page.getByRole("button",{name:/Show answer/}).click();
  await page.keyboard.press("3");
  await page.keyboard.press("ArrowRight");
  await expect(page.getByText("Practice complete")).toBeVisible();
  await page.getByRole("button",{name:"Review options",exact:true}).click();
  await page.getByRole("button",{name:/Back to today/}).click();
  await expect(page.getByText("All caught up for now")).toBeVisible();
  expect(writes).toEqual([]);
  await page.setViewportSize({width:320,height:750});
  await page.goto("/analysis?days=7");
  await expect(page.getByRole("link",{name:"7 days"})).toHaveAttribute("aria-current","page");
  await expect(page.locator(".summary-strip").getByText("0%",{exact:true})).toBeVisible();
  await expect(page.getByRole("img",{name:/1 review, 1 Again/})).toBeVisible();
  await expect(page.getByText("No reviews in the previous period.")).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(321);
  await page.goto("/analysis?view=activity&hours=month&pomodoro=month");
  await page.getByText("View daily values").click();
  await expect(page.getByText(/^\d{4}-\d{2}-\d{2}: 0 min · 1 review$/)).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(321);
  await request.post(fixtureURL+"/reset");
  await page.reload();
  await expect(page.getByText(/No focus sessions or reviews recorded in this 28-day window/)).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(321);
});
