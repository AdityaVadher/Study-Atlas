import {test,expect} from "@playwright/test";
import {fixtureURL} from "./notes-fixture.mjs";

test.beforeEach(async ({request,page})=>{
  await request.post(fixtureURL+"/reset");
  await page.addInitScript(()=>localStorage.setItem("study-atlas-cookie-consent","necessary"));
});

test("signup, invalid and single-use codes, logout, password login and reset", async ({request})=>{
  const email="new@example.test", password="test-password";
  const post=(route,data)=>request.post("/api/auth/"+route,{data});
  expect((await post("register",{name:"Tester",email,password})).ok()).toBeTruthy();
  expect((await post("verify-registration",{email,otp:"000000"})).ok()).toBeFalsy();
  expect((await post("verify-registration",{email,otp:"123456"})).ok()).toBeTruthy();
  expect((await post("verify-registration",{email,otp:"123456"})).ok()).toBeFalsy();
  expect((await (await request.get("/api/auth/me")).json()).user.email).toBe(email);
  await post("sign-out",{});
  expect((await (await request.get("/api/auth/me")).json()).user).toBeFalsy();
  expect((await post("sign-in",{email,password})).ok()).toBeTruthy();
  await post("sign-out",{});
  expect((await post("request-password-reset",{email})).ok()).toBeTruthy();
  expect((await post("confirm-password-reset",{email,password:"changed-pass",otp:"123456"})).ok()).toBeTruthy();
  expect((await post("sign-in",{email,password})).ok()).toBeFalsy();
  expect((await post("sign-in",{email,password:"changed-pass"})).ok()).toBeTruthy();
});

const capture = async (page,name) => {
  if(process.env.TOUR_SHOTS) await page.screenshot({path:process.env.TOUR_SHOTS+"/"+name+".png",animations:"disabled",style:"nextjs-portal{display:none!important}"});
};
test("new email account can set a name and daily goal and replay the tour",async({page})=>{
  test.setTimeout(120000);
  await page.goto("/account");
  await capture(page,"account");
  const click = name=>page.getByRole("button",{name,exact:true}).click();
  await click("Create account");
  await page.locator('[name=email]').fill("new@example.test");
  await page.locator('[name=password]').fill("test-password");
  await click("Send verification code");
  await click("Resend code");
  await expect(page.getByText(/fresh code/)).toBeVisible();
  await page.getByLabel("Email code").fill("123456");
  await click("Verify and create account");
  await expect(page.getByRole("heading",{name:/Welcome to/})).toBeVisible({timeout:45000});
  await page.getByLabel("What should we call you?").fill("Mira");
  await click("25 min");
  await capture(page,"welcome");
  await click("Take the quick tour");
  const tour=page.getByRole("dialog");
  await expect(tour).toBeVisible({timeout:25000});
  await expect(page.locator(".folio-focus-amount")).toContainText("of 25 min");
  await capture(page,"start");
  await click("Next");
  await click("Back");
  for(let i=1;i<5;i++){
    await click("Next");
    await expect(tour).toContainText((i+1)+" of 5");
  }
  await capture(page,"last");
  await click("Let’s begin");
  await expect(tour).toHaveCount(0);
  await page.goto("/account");
  await expect(page.locator("input[name=name]")).toHaveValue("Mira");
  await page.getByRole("link",{name:"Replay tutorial"}).click();
  await expect(tour).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(tour).toHaveCount(0);
});
test("Google callback requires a verifier and returning users bypass welcome",async({page})=>{
  await page.goto("/api/auth/google/callback?code=test-code");
  await expect(page.getByText(/Google sign-in didn’t finish/)).toBeVisible();
  await page.getByRole("button",{name:"Continue with Google"}).click();
  await expect(page).toHaveURL(/\/welcome$/);
  await page.getByRole("button",{name:"Skip setup"}).click();
  await expect(page.getByRole("heading",{name:"Today",exact:true})).toBeVisible({timeout:25000});
  await expect(page.locator(".folio-focus-amount")).toContainText("of 120 min");
  await page.request.post("/api/auth/sign-out");
  await page.goto("/api/auth/google/start");
  await expect(page.getByRole("heading",{name:"Today",exact:true})).toBeVisible({timeout:25000});
});
test("dark phone and reduced motion, reordered navigation and dismissal",async({page,context,baseURL})=>{
  await context.addCookies([{ name: "study_atlas_supabase_access", value: "student-fixture", url: baseURL }]);
  await page.addInitScript(()=>{
    localStorage.setItem("study-atlas-theme","dark");
    localStorage.setItem("study-atlas-nav-order",JSON.stringify(["home","library","focus","questions","calendar"]));
  });
  await page.setViewportSize({width:360,height:740});
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.goto("/welcome");
  await expect(page.getByRole("button",{name:"Skip setup"})).toBeInViewport();
  await capture(page,"phone");
  await page.getByRole("button",{name:"Take the quick tour"}).click();
  await page.getByRole("button",{name:"Next",exact:true}).click();
  await expect(page.getByRole("dialog")).toHaveAttribute("data-bottom","true");
  const marker = await page.locator(".tour-mark span").boundingBox();
  const tab = await page.locator('.folio-tabbar > [data-page="notes"]').boundingBox();
  expect(Math.abs(marker.x-tab.x)).toBeLessThan(6);
  await capture(page,"phone-tour");
  await page.setViewportSize({width:1000,height:760});
  await expect(page.getByRole("dialog")).toContainText("Open More");
  await page.getByRole("button",{name:"Skip tour"}).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
