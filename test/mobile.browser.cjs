// Run against a local static server. No real accounts or recordings.
const {chromium} = require("playwright");
const assert = require("node:assert/strict");
(async()=>{
  const browser = await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE});
  try {
    const context = await browser.newContext({viewport:{width:390,height:844},colorScheme:"dark"});
    const page = await context.newPage();
    page.setDefaultTimeout(12000);
    let loggedOut = false;
    await page.route("**/api/me",r=>r.fulfill({json:{user:{email:"reader@example.invalid"}}}));
    await page.route("**/api/auth/logout",r=>{loggedOut = r.request().method()==="POST";return r.fulfill({json:{ok:true}});});
    await page.goto("http://localhost:8787/");
    await page.waitForFunction(()=>navigator.serviceWorker.controller && account && clipsLoaded);
    await page.evaluate(()=>{S.step=7;S.name="Pellwick";S.people=[];S.elder.name="";S.mode="family";save();render();});
    for (const width of [320,375,390,430]) {
      await page.setViewportSize({width,height:844});
      const input = page.locator(".first .padd input");
      assert.ok((await input.boundingBox()).width>=210);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    }
    await page.getByRole("button",{name:"Account",exact:true}).click();
    const out=page.getByRole("button",{name:"Sign out",exact:true});
    await out.waitFor();
    assert.ok((await out.boundingBox()).y<440);
    await page.locator(".install-app").click();
    await page.getByRole("dialog",{name:"Add to Home Screen"}).waitFor();
    await page.keyboard.press("Escape");
    await page.evaluate(()=>{
      const event=new Event("beforeinstallprompt",{cancelable:true});
      event.prompt=()=>{window.promptShown=true;};
      window.dispatchEvent(event);
    });
    await page.locator(".install-app").click();
    assert.ok(await page.evaluate(()=>window.promptShown));
    await out.click();
    await page.locator("#go").waitFor();
    assert.ok(loggedOut);
    await page.unroute("**/api/me");
    await context.setOffline(true);
    await page.goto("http://localhost:8787/index.html",{waitUntil:"domcontentloaded"});
    await page.locator(".account-link").click();
    await page.locator(".local-access").waitFor();
    assert.equal(await page.evaluate(()=>S.name),"Pellwick");
    console.log("Mobile widths, installation guidance, prompt, logout and offline relaunch passed");
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
