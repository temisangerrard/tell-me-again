// Run with a local static server on port 8787. Synthetic account and microphone only.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
fs.mkdirSync("test-output", {recursive:true});
(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE, args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] });
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, permissions: ["microphone"] });
    const page = await context.newPage(), errors = [], posts = [];
    page.on("pageerror", e => errors.push(e.message));
    page.on("request", r => { if (r.method() === "POST") posts.push(r.url()); });
    await page.goto("http://localhost:8787");
    await page.evaluate(async () => {
      await loadClips(); S.step = 7; S.name = "Example"; S.me = { name: "Alex" };
      S.people = [{ n: "Mum", born: "", rel: "parent" }]; S.chapters = ["names", "home"]; S.asked = [];
      S.consent.askedAtRec = false; S.consent.transcribe = false; S.consent.write = false;
      S.okAge = []; sitting = null; tabNow = "sit"; save(); render();
    });
    await page.locator("#free-start").click(); await page.locator(".sheet .chip").click();
    await page.locator("#here").click(); await page.locator("#free-topic").fill("How did you meet Dad?");
    assert.equal(await page.locator(".whisper .q").count(), 0);
    assert.ok(await page.locator("#rec").isVisible());
    assert.equal(await page.locator(".open-session .seat").count(), 0);
    assert.ok(await page.evaluate(() => document.querySelector("#rec").getBoundingClientRect().bottom < document.querySelector(".tabbar").getBoundingClientRect().top), "record action above tabs");
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    for (const width of [320, 390]) {
      await page.setViewportSize({width, height:844});
      for (const theme of ["light", "night"]) {
        await page.evaluate(theme => document.documentElement.dataset.theme = theme, theme);
        assert.ok(await page.evaluate(() => document.querySelector("#rec").getBoundingClientRect().bottom < document.querySelector(".tabbar").getBoundingClientRect().top));
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        await page.screenshot({path: "test-output/open-session-" + theme + "-" + width + ".png"});
      }
    }
    await page.locator("#rec").click(); await page.locator("#brage").check();
    await page.locator("#bronly").click(); await page.locator(".iv").waitFor();
    assert.equal(await page.locator(".iv .q").innerText(), "How did you meet Dad?");
    assert.equal(await page.locator(".ivnext").isVisible(), false);
    await page.screenshot({path:"test-output/open-session-recording.png"});
    await page.waitForTimeout(4000); await page.locator(".ivend").click(); await page.locator(".ivend").click();
    await page.waitForFunction(() => clips.length === 1 && !live);
    assert.equal(await page.evaluate(() => clips[0].q), "How did you meet Dad?");
    assert.equal(await page.evaluate(() => S.asked.length), 0);
    assert.ok(await page.evaluate(() => clips[0].blob.size > 0));
    await page.reload(); await page.waitForFunction(() => clips.length === 1);
    assert.equal(await page.evaluate(() => clips[0].q), "How did you meet Dad?");
    assert.deepEqual(posts, []); assert.deepEqual(errors, []);
    console.log("390px: free session, custom topic, consent, microphone capture, local persistence, no POST.");
  } finally { await browser.close(); }
  require("node:child_process").execFileSync(process.execPath, ["test/product-metrics.browser.cjs"], {stdio:"inherit",env:process.env});
})().catch(e => { console.error(e); process.exit(1); });
