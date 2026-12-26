// Local browser, synthetic email and fake responses only. No production calls.
const {chromium}=require("playwright");
const assert=require("node:assert/strict");
const fs=require("node:fs");fs.mkdirSync("test-output",{recursive:true});
(async()=>{
const browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,args:["--no-sandbox"]});
try{
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 const page=await context.newPage(),events=[],errors=[];let owner=false, delayIdentity=false;
 page.on("pageerror",e=>errors.push(e.message));
 await page.route("**/api/**",async route=>{
  const path=new URL(route.request().url()).pathname;
  if(path==="/api/metrics"){events.push({method:route.request().method(),body:route.request().postDataJSON()});return route.fulfill({json:{ok:true}});}
  if(path==="/api/auth/start")return route.fulfill({json:{ok:true}});
  if(path==="/api/auth/verify"){owner=true;return route.fulfill({json:{user:{email:"owner@example.com",created:1,owner:true}}});}
  if(path==="/api/me") { if(delayIdentity) await new Promise(resolve=>setTimeout(resolve,500)); return route.fulfill(owner?{json:{user:{email:"owner@example.com",created:1,owner:true}}}:{status:401,json:{error:"No account."}}); }
  if(path==="/api/admin/metrics")return route.fulfill({json:{registered:12,since:"2026-11-27",end:"2026-12-26",counts:{app_open:15,setup_completed:8,story_saved:4,book_previewed:3,book_downloaded:2},returned:5}});
  return route.fulfill({status:404,json:{}});
 });
 await page.goto("http://localhost:8787/");
 await page.locator("#go").waitFor();
 assert.deepEqual(events,[],"no default usage capture");
 for(const width of [320,390])for(const theme of ["white","night"]){
  await page.setViewportSize({width,height:844});await page.evaluate(t=>document.documentElement.dataset.theme=t,theme);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.locator(".usage-invite").scrollIntoViewIfNeeded();
  await page.screenshot({path:`test-output/usage-${theme}-${width}.png`});
 }
 await page.locator(".usage-invite button").filter({hasText:"Allow"}).click();
 await page.waitForFunction(()=>localStorage.getItem("tma-usage-choice-v1")==="yes");
 await page.locator("#go").click(); await page.locator('[data-w="family"]').click();
 await page.locator(".padd input").fill("Mum");await page.locator("#myname").fill("Alex");await page.locator("#name").fill("Example");await page.locator("#n").click();
 await page.locator("#free-start").click();await page.locator(".sheet .chip").click();await page.locator("#here").click();await page.locator("#wr").click();
 await page.locator("#wq").fill("The garden");await page.locator("#wt").fill("A fictional story about a garden.");await page.locator("#ws").click();
 await page.waitForFunction(()=>clips.length===1);await page.getByRole("tab",{name:"Family"}).click();
 await page.getByRole("switch",{name:"Share usage data"}).click();await page.waitForFunction(()=>localStorage.getItem("tma-usage-choice-v1")==="no");
 await page.waitForFunction(()=>localStorage.getItem("tma-usage-delete-v1")==="[]");
 assert.deepEqual(events.filter(x=>x.method==="POST").map(x=>x.body.event),["app_open","setup_completed","story_saved"]);
 for(const x of events){assert.ok(x.body.id);assert.ok(!JSON.stringify(x.body).includes("garden"));}
 assert.equal(events.at(-1).method,"DELETE");
 await page.getByRole("button",{name:"Continue with email"}).click();await page.locator("#em").fill("owner@example.com");await page.getByRole("button",{name:"Email me a code"}).click();
 await page.locator("#cd").fill("123456");await page.getByRole("button",{name:"Check the code"}).click();
 await page.getByRole("button",{name:"Product dashboard"}).click();await page.locator(".owner-total").waitFor();
 assert.equal(await page.locator(".owner-total").innerText(),"12");
 for(const width of [320,390])for(const theme of ["white","night"]){
  await page.setViewportSize({width,height:844});await page.evaluate(t=>document.documentElement.dataset.theme=t,theme);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.screenshot({path:`test-output/dashboard-${theme}-${width}.png`});
 }
 // A consenting owner who reloads must not be measured while identity is still loading.
 const count=events.length;delayIdentity=true;await page.evaluate(()=>localStorage.setItem("tma-usage-choice-v1","yes"));
 await page.reload();await page.waitForFunction(()=>metricsIdentityReady && account?.owner);
 await page.waitForTimeout(100);assert.equal(events.length,count,"owner reload must not generate usage events");
 assert.deepEqual(errors,[]);console.log("Phone widths 320/390: guest capture, positive consent, withdrawal, optional OTP, owner dashboard.");
}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
