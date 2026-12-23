import test from "node:test";
import assert from "node:assert/strict";
import { app } from "./app.mjs";

async function withApp(fn) { const a = app(); try { await a.ready; await fn(a.w, a.w.document, a); } finally { await a.close(); } }
const back = (w) => new Promise((r) => { w.addEventListener("popstate", () => setTimeout(r, 0), { once: true }); w.history.back(); });
const family = (w) => w.eval('S.step = 7; S.name = "Ade"; S.people = [{ n: "Mum", born: "", rel: "parent" }]; clips = []; sitting = null; personView = null; tabNow = "sit"; render(); navMark()');

test("Back in sign-up returns to the previous step, not off the app", () => withApp(async (w, d) => {
  w.eval("go(1)");
  const nm = d.querySelector("#name"); nm.value = "Ade"; nm.dispatchEvent(new w.Event("input")); d.querySelector("#n").click();
  assert.equal(w.eval("S.step"), 6);
  await back(w);
  assert.equal(w.eval("S.step"), 1); assert.match(d.querySelector("h2").textContent, /family called/);
}));

test("Back from a tab returns to the tab before it", () => withApp(async (w, d) => {
  family(w);
  d.querySelector('[data-t="family"]').click(); d.querySelector('[data-t="make"]').click();
  await back(w); assert.equal(d.querySelector('[data-t="family"]').getAttribute("aria-selected"), "true");
  await back(w); assert.equal(d.querySelector('[data-t="sit"]').getAttribute("aria-selected"), "true");
}));

test("Back from a person's page returns to the family", () => withApp(async (w, d) => {
  family(w);
  d.querySelector(".sitopen").click(); assert.match(d.querySelector("#sit").textContent, /Mum/); assert.ok(d.querySelector(".gback"), "on Mum's page");
  await back(w); assert.equal(d.querySelector(".gback"), null); assert.ok(d.querySelector(".nextup"), "the family again");
}));

test("Back closes an open sheet first and stays on the same screen", () => withApp(async (w, d) => {
  family(w); d.querySelector('[data-t="family"]').click(); d.querySelector('[data-t="make"]').click();
  d.querySelector("#make .cta").click(); assert.ok(d.querySelector(".sheetback"), "sheet open");
  await back(w); assert.equal(d.querySelector(".sheetback"), null, "sheet closed");
  assert.equal(d.querySelector('[data-t="make"]').getAttribute("aria-selected"), "true", "still on Make");
}));

test("Back from a sitting returns to the Sit home", () => withApp(async (w, d) => {
  family(w);
  d.querySelector(".nextup .cta").click(); await new Promise((r) => setTimeout(r, 0));
  assert.ok(d.querySelector(".whisper"), "in the sitting");
  await back(w); assert.equal(d.querySelector(".whisper"), null); assert.ok(d.querySelector(".nextup"), "Sit home");
  assert.equal(w.eval("sitting"), null);
}));

test("a reload keeps the tab you were on", () => withApp((w, d) => {
  family(w); d.querySelector('[data-t="make"]').click();
  w.eval('tabNow = "sit"; navRestore(); render()');
  assert.equal(d.querySelector('[data-t="make"]').getAttribute("aria-selected"), "true");
}));

test("the games are gone: three tabs, no game code, and no room or call endpoints on the server", async () => {
  await withApp(async (w, d) => {
    family(w);
    assert.deepEqual([...d.querySelectorAll(".tabbtn")].map((b) => b.dataset.t), ["sit", "make", "family"]);
    for (const g of ["renderPlay", "playBot", "mountRoom", "guestScreen", "callDock", "recordWin", "totalWins", "Engines"]) assert.equal(w.eval(`typeof ${g}`), "undefined", g);
    assert.doesNotMatch(d.body.textContent, /Ludo|Ayo|Whot|Games won|Game sounds/);
    assert.doesNotMatch(d.querySelector(".rhead").textContent, /Season one/);
  });
  const { readFileSync } = await import("node:fs");
  const worker = readFileSync(new URL("../src/worker.js", import.meta.url), "utf8"), cfg = readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8");
  assert.doesNotMatch(worker, /\/api\/rooms|\/api\/ice|ROOMS\./);
  assert.match(cfg, /"deleted_classes": \["Room"\]/, "the room class is retired with a migration, not just dropped");
});

test("styles the Family switches and error text used to borrow from the game stylesheets are still loaded", async () => {
  const { readFileSync } = await import("node:fs");
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const css = [...html.matchAll(/href="(css\/[^"]+\.css)"/g)].map((m) => readFileSync(new URL(`../${m[1]}`, import.meta.url), "utf8")).join("\n");
  for (const sel of [/^\.rule \{/m, /^\.tg \{/m, /^\.tg\[aria-checked=true\]::after/m, /^\.err \{/m]) assert.match(css, sel);
});
